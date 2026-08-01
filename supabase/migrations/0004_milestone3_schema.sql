-- Milestone 3: guest ordering page (browse + cart, no payment yet).
-- packages/catalogue_items are the ops-managed product catalog, not
-- property-scoped — the same catalogue is offered to every guest.
--
-- contains_alcohol exists in the schema per the spec's data model, but
-- is fixed to false everywhere in this build: the PM catalogue screen
-- doesn't expose a way to set it, and the RLS write policies below
-- reject any attempt to set it via a raw request too. Alcohol ordering
-- itself waits on the legal question in spec section 7.
--
-- orders/order_lines are intentionally not created yet — nothing writes
-- to them until Stripe checkout exists (Milestone 4). The cart for this
-- milestone lives in the guest's browser only.

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tagline text,
  price_cents int not null,
  contains_alcohol boolean not null default false,
  item_labels text[] not null default '{}',
  is_local_nz boolean not null default false,
  origin_story text,
  created_at timestamptz not null default now()
);

create table public.catalogue_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  unit text not null,
  price_cents int not null,
  category text not null,
  contains_alcohol boolean not null default false,
  is_local_nz boolean not null default false,
  origin_story text,
  created_at timestamptz not null default now()
);

alter table public.packages enable row level security;
alter table public.catalogue_items enable row level security;

-- Any signed-in PM/owner can manage the shared catalogue — there's no
-- per-property ownership for these, and no separate "ops" role in this
-- build (spec section 4 only defines pm/owner/vendor).
create policy "PMs manage packages"
  on public.packages for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and contains_alcohol = false
  );

create policy "PMs manage catalogue items"
  on public.catalogue_items for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and contains_alcohol = false
  );

-- The guest ordering page is public (no login) — anyone with a booking's
-- link can browse the non-alcohol catalogue. Booking lookups themselves
-- go through the server-side admin client (the unguessable token in the
-- URL is the real access control), so no public policy is added on
-- `bookings` here.
create policy "Anyone can view non-alcohol packages"
  on public.packages for select
  using (contains_alcohol = false);

create policy "Anyone can view non-alcohol catalogue items"
  on public.catalogue_items for select
  using (contains_alcohol = false);

-- Starter catalogue, leaning NZ-made/local where practical. Edit or
-- replace through the Catalogue screen in the PM portal.

insert into public.packages (name, tagline, price_cents, item_labels, is_local_nz, origin_story) values
  ('Weekend Welcome Basket', 'Breakfast basics for your first mornings', 4500, array['Milk','Bread','Eggs','Butter','Coffee'], true, 'Free-range eggs from a Waikato farm, bread baked locally.'),
  ('Kiwi BBQ Night', 'Everything for a backyard barbecue', 6500, array['Sausages','Buns','Salad','Tomato sauce'], true, 'Sausages from a family butcher in Hawke''s Bay.'),
  ('Family Grocery Top-Up', 'A fuller pantry for longer stays', 9500, array['Pasta','Rice','Tinned tomatoes','Snacks','Fruit'], false, null);

insert into public.catalogue_items (sku, name, unit, price_cents, category, is_local_nz, origin_story) values
  ('DAIRY-MILK-2L', 'Milk', '2L', 550, 'Dairy', true, 'From a Waikato dairy co-op.'),
  ('BAKERY-BREAD', 'Bread loaf', 'each', 450, 'Bakery', true, 'Baked fresh by a local bakery.'),
  ('DAIRY-EGGS-12', 'Free-range eggs', 'dozen', 850, 'Dairy', true, 'Free-range, from a Waikato farm.'),
  ('DAIRY-BUTTER-500', 'Butter', '500g', 700, 'Dairy', true, null),
  ('PANTRY-COFFEE-200', 'Ground coffee', '200g', 1200, 'Pantry', true, 'Roasted in Wellington.'),
  ('PRODUCE-BANANA-1KG', 'Bananas', '1kg', 400, 'Produce', false, null),
  ('PRODUCE-APPLE-1KG', 'Apples', '1kg', 500, 'Produce', true, 'Hawke''s Bay orchards.'),
  ('PANTRY-PASTA-500', 'Pasta', '500g', 350, 'Pantry', false, null),
  ('PANTRY-RICE-1KG', 'Rice', '1kg', 450, 'Pantry', false, null),
  ('HOUSEHOLD-TP-6', 'Toilet paper', '6 pack', 900, 'Household', true, 'Made from NZ pine plantations.'),
  ('HOUSEHOLD-DISHSOAP', 'Dish soap', '500ml', 500, 'Household', true, null),
  ('MEAT-SAUSAGE-1KG', 'Sausages', '1kg', 1100, 'Meat', true, 'Family butcher, Hawke''s Bay.'),
  ('BAKERY-BUNS-6', 'Burger buns', '6 pack', 400, 'Bakery', true, 'Baked fresh by a local bakery.');
