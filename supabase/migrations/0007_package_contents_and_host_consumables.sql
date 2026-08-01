-- Three fixes from browser testing:
--
-- 1. package_items defines what's actually inside each package (static,
--    admin-managed). order_line_package_items is the per-order packing
--    checklist, auto-generated from package_items the moment an order
--    line references a package — done with a trigger, not app code, so
--    every code path that ever creates a package order line (test
--    seeding now, the real Stripe webhook later) gets correct contents
--    with no risk of forgetting to call a helper. Guests and vendors
--    still only ever see the package as one bundled product — only the
--    admin packing screen expands it. The collect-time lock extends to
--    this table with the same pattern as order_lines.
--
-- 2. (No schema change — vendor pricing removal is app-code only.)
--
-- 3. host_consumables replaces catalogue_items as what consumable_flags
--    points at. Host consumables (toilet paper, dish soap, ...) are a
--    different category from the guest grocery shop — never
--    guest-purchasable, always host-billed — so they get their own
--    table, never exposed to the public guest ordering page.

-- === package_items (definition) ===

create table public.package_items (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages (id) on delete cascade,
  catalogue_item_id uuid not null references public.catalogue_items (id) on delete restrict,
  quantity int not null,
  created_at timestamptz not null default now()
);

alter table public.package_items enable row level security;

create policy "Admin manages package items"
  on public.package_items for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- === order_line_package_items (per-order packing checklist) ===

create table public.order_line_package_items (
  id uuid primary key default gen_random_uuid(),
  order_line_id uuid not null references public.order_lines (id) on delete cascade,
  catalogue_item_id uuid not null references public.catalogue_items (id) on delete restrict,
  quantity int not null,
  packed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.order_line_package_items enable row level security;

create policy "Admin can view all order line package items"
  on public.order_line_package_items for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

create policy "Admin can insert order line package items"
  on public.order_line_package_items for insert
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- Same collect-time lock as order_lines: only editable while the parent
-- order (reached via order_lines) is still received or packed.
create policy "Admin can update order line package items before collection"
  on public.order_line_package_items for update
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
    and exists (
      select 1 from public.order_lines ol
      join public.orders o on o.id = ol.order_id
      where ol.id = order_line_package_items.order_line_id
        and o.status in ('received', 'packed')
    )
  );

create policy "Admin can delete unlocked order line package items"
  on public.order_line_package_items for delete
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
    and exists (
      select 1 from public.order_lines ol
      join public.orders o on o.id = ol.order_id
      where ol.id = order_line_package_items.order_line_id
        and o.status in ('received', 'packed')
    )
  );

-- Explosion trigger: whenever an order_line is inserted with a
-- package_id, snapshot that package's current contents into
-- order_line_package_items, scaled by the quantity ordered.
create or replace function public.explode_package_order_line()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.package_id is not null then
    insert into public.order_line_package_items (order_line_id, catalogue_item_id, quantity)
    select new.id, pi.catalogue_item_id, pi.quantity * new.quantity
    from public.package_items pi
    where pi.package_id = new.package_id;
  end if;
  return new;
end;
$$;

create trigger on_order_line_package_insert
  after insert on public.order_lines
  for each row execute function public.explode_package_order_line();

-- Seed contents for the existing starter packages, using only items
-- that actually exist in the catalogue.

insert into public.package_items (package_id, catalogue_item_id, quantity)
select p.id, ci.id, 1
from public.packages p, public.catalogue_items ci
where p.name = 'Weekend Welcome Basket'
  and ci.sku in ('DAIRY-MILK-2L', 'BAKERY-BREAD', 'DAIRY-EGGS-12', 'DAIRY-BUTTER-500', 'PANTRY-COFFEE-200');

insert into public.package_items (package_id, catalogue_item_id, quantity)
select p.id, ci.id, 1
from public.packages p, public.catalogue_items ci
where p.name = 'Kiwi BBQ Night'
  and ci.sku in ('MEAT-SAUSAGE-1KG', 'BAKERY-BUNS-6');

insert into public.package_items (package_id, catalogue_item_id, quantity)
select p.id, ci.id, 1
from public.packages p, public.catalogue_items ci
where p.name = 'Family Grocery Top-Up'
  and ci.sku in ('PANTRY-PASTA-500', 'PANTRY-RICE-1KG', 'PRODUCE-BANANA-1KG', 'PRODUCE-APPLE-1KG');

-- === host_consumables ===

create table public.host_consumables (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null,
  category text,
  created_at timestamptz not null default now()
);

alter table public.host_consumables enable row level security;

create policy "Vendors can view host consumables"
  on public.host_consumables for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'vendor')
  );

create policy "Admin manages host consumables"
  on public.host_consumables for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

insert into public.host_consumables (name, unit, category) values
  ('Toilet paper', 'roll', 'Bathroom'),
  ('Dish soap', 'bottle', 'Kitchen'),
  ('Laundry powder', 'box', 'Laundry'),
  ('All-purpose cleaner', 'bottle', 'Cleaning'),
  ('Bin liners', 'roll', 'Cleaning'),
  ('Paper towels', 'roll', 'Kitchen'),
  ('Sponges', 'pack', 'Kitchen'),
  ('Salt & pepper', 'set', 'Kitchen');

-- === consumable_flags: retarget from catalogue_items to host_consumables ===

alter table public.consumable_flags drop column catalogue_item_id;

alter table public.consumable_flags
  add column host_consumable_id uuid references public.host_consumables (id) on delete set null;
