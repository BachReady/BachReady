-- Adds real pricing to the host-consumables path (host_consumables has
-- never had a price or cost column at all) and rounds out catalogue_items
-- with the extra descriptive fields the new supplier CSV carries. Also
-- retires the placeholder content both tables have carried since their
-- original seed migrations (0004, 0007).
--
-- cost_price_cents on host_consumables gets the exact same column-lock
-- treatment as catalogue_items.cost_price_cents / order_lines's
-- unit_cost_price_cents (migration 0009): a PM's own session must never
-- be able to read what BachReady pays, only what the PM is charged.
--
-- === Why catalogue_items is hidden, not deleted ===
--
-- host_consumables' 8 placeholder rows are genuinely unreferenced
-- anywhere and are hard-deleted below. catalogue_items' 13 starter rows
-- are not: 11 of them are wired into the 3 starter packages via
-- package_items, and 7 of those 11 also have real order history through
-- order_line_package_items (two test orders against Demo Beach House,
-- confirmed still an active testing property — its readiness checklist
-- was regenerated as recently as this session's own readiness rework).
-- Both FKs are `on delete restrict`, and touching that order history is
-- explicitly out of scope here. Instead, catalogue_items gets a real
-- `retired` column enforced at the RLS layer on both the guest-facing
-- and PM-facing read policies — the same shape as the alcohol_sales
-- flag from migration 0022 — so retired rows are actually invisible
-- everywhere a person browses the catalogue, without deleting a row any
-- FK still points at. The 3 starter packages get the identical
-- treatment below, for the same reason (see that section) — a hard
-- delete was tried first and rejected on its own separate constraint
-- violation, not just this one. Two independent constraints blocking
-- the same delete is the schema's way of saying soft-retire should be
-- the default for anything with transactional history behind it, not a
-- fallback reached for after a delete fails.

-- === host_consumables: pricing + descriptive columns ===

alter table public.host_consumables
  add column sku text unique,
  add column item_type text,
  add column tier text,
  add column sourcing text,
  add column price_cents int,
  add column cost_price_cents int,
  add column is_local_nz boolean not null default false,
  add column origin_story text;

-- Additive grant only — host_consumables' authenticated access was
-- already narrowed to (id, name, unit, category, created_at) in 0009,
-- with no insert/update grant at all (nothing writes this table via a
-- session client; the CSV importer below uses the service-role client,
-- same as catalogue_items' importer). cost_price_cents is deliberately
-- left out of this grant.
grant select (
  sku, item_type, tier, sourcing, price_cents, is_local_nz, origin_story
) on public.host_consumables to authenticated;

-- === host_consumables: retire the 8 migration-0007 placeholder rows ===
--
-- Confirmed zero references from consumable_check_lines or
-- restock_order_lines — clean hard delete, no FK concerns.

delete from public.host_consumables where id in (
  '09346192-bec5-4f4d-a46f-e24c641ad2a5',
  'af205a9b-ed8e-421b-aa56-8b3d721efedb',
  '77861947-3aeb-4457-a613-ed67a1b52bfd',
  '047f5b11-f999-4448-96f5-18adc165d1cd',
  'df78172b-1b5d-4773-ae3e-3a5cf9137a21',
  'c31c9f88-7810-4549-a572-b005e3da9240',
  '21486f5d-8891-4225-abbc-2ae9b5c527b7',
  '6f64595e-d7cf-43fd-8111-7893fef89963'
);

-- === catalogue_items: descriptive columns the new CSV adds ===
--
-- price_cents and cost_price_cents already exist (0004, 0009) — the CSV's
-- cost_cents column maps into the existing cost_price_cents, not a new
-- column, keeping one name for the concept across both tables.

alter table public.catalogue_items
  add column band text,
  add column sourcing text,
  add column season_start_month smallint,
  add column season_end_month smallint,
  add column retired boolean not null default false;

grant select (
  band, sourcing, season_start_month, season_end_month, retired
) on public.catalogue_items to anon, authenticated;

grant insert (
  band, sourcing, season_start_month, season_end_month
) on public.catalogue_items to authenticated;

grant update (
  band, sourcing, season_start_month, season_end_month
) on public.catalogue_items to authenticated;

-- retired itself is never granted insert/update to anon/authenticated —
-- only the service role flips it, same posture as cost_price_cents,
-- though for a different reason (curation control, not secrecy).

drop policy "Anyone can view catalogue items respecting alcohol flag" on public.catalogue_items;

create policy "Anyone can view catalogue items respecting alcohol flag"
  on public.catalogue_items for select
  using (retired = false and (contains_alcohol = false or public.alcohol_sales_enabled()));

drop policy "PMs manage catalogue items" on public.catalogue_items;

create policy "PMs manage catalogue items"
  on public.catalogue_items for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and retired = false
    and (contains_alcohol = false or public.alcohol_sales_enabled())
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and contains_alcohol = false
  );

-- === catalogue_items: retire the 13 migration-0004 starter rows plus one
-- leftover QA test row (not part of that seed, but the same inert,
-- zero-purpose profile as the rest of this session's cruft retirement) ===

update public.catalogue_items
set retired = true
where sku in (
  'DAIRY-MILK-2L', 'BAKERY-BREAD', 'DAIRY-EGGS-12', 'DAIRY-BUTTER-500',
  'PANTRY-COFFEE-200', 'PRODUCE-BANANA-1KG', 'PRODUCE-APPLE-1KG',
  'PANTRY-PASTA-500', 'PANTRY-RICE-1KG', 'HOUSEHOLD-TP-6',
  'HOUSEHOLD-DISHSOAP', 'MEAT-SAUSAGE-1KG', 'BAKERY-BUNS-6',
  'QA-STOCK-TEST'
);

-- === packages: retire the 3 starter packages (not deleted) ===
--
-- Deleting them was tried first and rejected: order_lines has its own
-- check constraint requiring exactly one of package_id/catalogue_item_id
-- to be non-null. Nulling package_id via the FK's own `on delete set
-- null` leaves both null on the 2 Demo Beach House order_lines that
-- reference these packages, violating that constraint outright — a
-- second, independent way this same delete turned out to be unsafe.
-- Two different constraints blocking the same operation isn't
-- coincidence; it's the schema saying hard deletes don't belong here.
-- Soft-retire (matching catalogue_items above) sidesteps this
-- completely: nothing referencing these packages — package_items,
-- order_lines, order_line_package_items — is touched at all.

alter table public.packages
  add column retired boolean not null default false;

update public.packages
set retired = true
where name in ('Weekend Welcome Basket', 'Kiwi BBQ Night', 'Family Grocery Top-Up');

drop policy "Anyone can view non-alcohol packages" on public.packages;

create policy "Anyone can view non-alcohol packages"
  on public.packages for select
  using (retired = false and contains_alcohol = false);

drop policy "PMs manage packages" on public.packages;

create policy "PMs manage packages"
  on public.packages for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and retired = false
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and contains_alcohol = false
  );
