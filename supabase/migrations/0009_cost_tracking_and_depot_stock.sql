-- Cost data protection + depot stock tracking.
--
-- Cost is a genuinely different sensitivity class from everything else on
-- catalogue_items/order_lines: RLS only controls which *rows* a request
-- can see, not which *columns* within an allowed row. A guest's anon-key
-- request and a PM's own authenticated session both currently pass the
-- existing row policies on catalogue_items — so hiding cost with another
-- row policy would do nothing; cost has to be locked out at the column
-- level instead. Column-level GRANT/REVOKE is the only Postgres
-- mechanism for that, and it's keyed to the Postgres role (anon /
-- authenticated / service_role), not the app's own accounts.role column
-- — every logged-in user (pm, vendor, admin) is the same `authenticated`
-- Postgres role. That means even the admin's own browser session cannot
-- read cost_price_cents/unit_cost_price_cents once revoked; only the
-- service-role client (createAdminClient()) can, same as the rest of
-- this table's data continues to work for anon/authenticated through an
-- explicit column allow-list re-grant below.
--
-- Depot stock (stocked/quantity_on_hand/low_stock_threshold) isn't
-- described as secret the way cost is, but per-item stock is an
-- admin/ops concern, not something guests or PMs need to see or touch —
-- it's excluded from the anon/authenticated column grants for the same
-- reason, and managed entirely through the new admin-only screen (which
-- uses the service-role client, so RLS/column grants don't gate it).
--
-- Stock decrements happen in a trigger, not app code — same reasoning
-- the package-explosion trigger in migration 0007 already used: every
-- code path that ever flips a task's `packed` flag (today's admin
-- packing dashboard, tomorrow's other callers) gets correct stock
-- accounting automatically, with no helper function to remember to call.

-- === catalogue_items: cost + stock columns ===

alter table public.catalogue_items
  add column cost_price_cents int,
  add column stocked boolean not null default false,
  add column quantity_on_hand int not null default 0,
  add column low_stock_threshold int;

revoke select, insert, update on public.catalogue_items from anon, authenticated;

grant select (
  id, sku, name, unit, price_cents, category, contains_alcohol,
  is_local_nz, origin_story, created_at
) on public.catalogue_items to anon, authenticated;

grant insert (
  sku, name, unit, price_cents, category, is_local_nz, origin_story
) on public.catalogue_items to authenticated;

grant update (
  sku, name, unit, price_cents, category, is_local_nz, origin_story
) on public.catalogue_items to authenticated;

-- === host_consumables: stock columns ===

alter table public.host_consumables
  add column stocked boolean not null default false,
  add column quantity_on_hand int not null default 0,
  add column low_stock_threshold int;

-- No app code currently inserts/updates host_consumables via a session
-- client at all (the starter rows were seeded directly in migration
-- 0007) — the new admin screen is the first management UI for this
-- table and uses the service-role client, so authenticated only needs
-- read access to the fields the vendor flagging dropdown already uses.
revoke select, insert, update on public.host_consumables from authenticated;

grant select (id, name, unit, category, created_at) on public.host_consumables to authenticated;

-- === order_lines: cost snapshot column ===
--
-- Named unit_cost_price_cents (not cost_price_cents) to match the
-- existing unit_price_cents column exactly — both are per-unit, with
-- quantity * unit_..._cents giving the line total. For a package line,
-- this is the per-package cost (sum of its contents' costs at order
-- time), snapshotted once at order-creation so later catalogue cost
-- changes or package recomposition never rewrite historical margin.
-- Nothing currently writes order_lines via a session client (orders are
-- either seeded directly with the secret key for testing, or will be
-- created by the Milestone 4 webhook, which also runs with the service
-- role) — the app-facing grants below only need to keep today's admin
-- packing dashboard (packed toggle) and vendor/admin reads working.

alter table public.order_lines
  add column unit_cost_price_cents int;

revoke select, insert, update on public.order_lines from anon, authenticated;

grant select (
  id, order_id, package_id, catalogue_item_id, quantity,
  unit_price_cents, packed, created_at
) on public.order_lines to authenticated;

grant insert (
  order_id, package_id, catalogue_item_id, quantity, unit_price_cents, packed
) on public.order_lines to authenticated;

grant update (packed) on public.order_lines to authenticated;

-- === stock decrement trigger ===
--
-- order_lines and order_line_package_items both have catalogue_item_id,
-- quantity, and packed columns with matching meanings, so one function
-- handles both trigger sources. A direct catalogue-item order line has
-- catalogue_item_id set and package_id null; a package-type order line
-- has catalogue_item_id null (its contents live in
-- order_line_package_items instead), so the guard below is a no-op for
-- the package line's own row and the real decrement happens once per
-- exploded content row.
create or replace function public.adjust_catalogue_item_stock_on_pack()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.catalogue_item_id is null then
    return new;
  end if;

  if new.packed and not old.packed then
    update public.catalogue_items
    set quantity_on_hand = quantity_on_hand - new.quantity
    where id = new.catalogue_item_id and stocked = true;
  elsif old.packed and not new.packed then
    update public.catalogue_items
    set quantity_on_hand = quantity_on_hand + new.quantity
    where id = new.catalogue_item_id and stocked = true;
  end if;

  return new;
end;
$$;

create trigger on_order_line_packed_adjust_stock
  after update on public.order_lines
  for each row
  when (old.packed is distinct from new.packed)
  execute function public.adjust_catalogue_item_stock_on_pack();

create trigger on_order_line_package_item_packed_adjust_stock
  after update on public.order_line_package_items
  for each row
  when (old.packed is distinct from new.packed)
  execute function public.adjust_catalogue_item_stock_on_pack();

-- Deliberately no check (quantity_on_hand >= 0) constraint — negative
-- stock is meant to surface as a visible anomaly on the admin screen
-- (a miscount or unlogged delivery), not be silently clamped or block
-- packing that's otherwise legitimate.
