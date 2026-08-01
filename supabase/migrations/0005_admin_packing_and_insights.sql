-- Admin role, orders/order_lines/consumable_flags, packing dashboard,
-- and demand insights.
--
-- orders.status is a real, extensible state machine — not something
-- implicit in application code:
--   received  — payment confirmed (Stripe webhook, Milestone 4; for now
--               seeded directly to simulate a paid order)
--   packed    — every line item ticked on the packing screen
--   collected — vendor has picked it up from the hub; line items lock
--   delivered — vendor has stocked the property; delivered_at is set
--
-- Two additions beyond the spec's original data model, both necessary
-- for what's being built here:
--   order_lines.packed             — per-line packing check-off state
--   consumable_flags.catalogue_item_id — lets flags be grouped reliably,
--     instead of trying to group free-text notes

-- === admin role ===

do $$
declare
  existing_check text;
begin
  select conname into existing_check
  from pg_constraint
  where conrelid = 'public.accounts'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%role%';

  if existing_check is not null then
    execute format('alter table public.accounts drop constraint %I', existing_check);
  end if;
end $$;

alter table public.accounts
  add constraint accounts_role_check check (role in ('pm', 'owner', 'vendor', 'admin'));

-- === orders ===

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  status text not null default 'received' check (status in ('received', 'packed', 'collected', 'delivered')),
  subtotal_cents int not null,
  delivery_fee_cents int not null default 0,
  total_cents int not null,
  alcohol_consent_at timestamptz,
  stripe_payment_intent_id text,
  assigned_vendor_id uuid references public.accounts (id) on delete set null,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create policy "Admin manages all orders"
  on public.orders for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

create policy "Vendor can view own assigned orders"
  on public.orders for select
  using (assigned_vendor_id = auth.uid());

-- A vendor can move their own assigned order exactly one step forward:
-- packed -> collected, or collected -> delivered. The subquery reads the
-- row's status as committed before this statement, so it can't be
-- satisfied by chaining straight from packed to delivered, or moving
-- backward, in one request.
create policy "Vendor progresses own assigned order status"
  on public.orders for update
  using (assigned_vendor_id = auth.uid())
  with check (
    assigned_vendor_id = auth.uid()
    and (
      (
        status = 'collected'
        and exists (
          select 1 from public.orders o where o.id = orders.id and o.status = 'packed'
        )
      )
      or (
        status = 'delivered'
        and delivered_at is not null
        and exists (
          select 1 from public.orders o where o.id = orders.id and o.status = 'collected'
        )
      )
    )
  );

-- === order_lines ===

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  package_id uuid references public.packages (id) on delete set null,
  catalogue_item_id uuid references public.catalogue_items (id) on delete set null,
  quantity int not null,
  unit_price_cents int not null,
  packed boolean not null default false,
  created_at timestamptz not null default now(),
  check (
    (package_id is not null and catalogue_item_id is null)
    or (package_id is null and catalogue_item_id is not null)
  )
);

alter table public.order_lines enable row level security;

create policy "Admin can view all order lines"
  on public.order_lines for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

create policy "Admin can insert order lines"
  on public.order_lines for insert
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- The collect-time lock: admin can only tick/untick a line while its
-- parent order is still received or packed. Once the order is collected
-- or delivered, this update is rejected at the database level — the
-- packing checkbox UI has nothing to override, same principle as the
-- photo-review flow being a one-way approval, not an editable record.
create policy "Admin can update order lines before collection"
  on public.order_lines for update
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
    and exists (
      select 1 from public.orders o
      where o.id = order_lines.order_id and o.status in ('received', 'packed')
    )
  );

create policy "Admin can delete unlocked order lines"
  on public.order_lines for delete
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
    and exists (
      select 1 from public.orders o
      where o.id = order_lines.order_id and o.status in ('received', 'packed')
    )
  );

create policy "Vendor can view own assigned order lines"
  on public.order_lines for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_lines.order_id and o.assigned_vendor_id = auth.uid()
    )
  );

-- === consumable_flags ===

create table public.consumable_flags (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  vendor_id uuid not null references public.accounts (id) on delete cascade,
  catalogue_item_id uuid references public.catalogue_items (id) on delete set null,
  raised_at timestamptz not null default now(),
  note text,
  status text not null default 'open' check (status in ('open', 'ordered', 'resolved'))
);

alter table public.consumable_flags enable row level security;

create policy "Assigned vendors can raise consumable flags"
  on public.consumable_flags for insert
  with check (
    vendor_id = auth.uid()
    and exists (
      select 1 from public.property_vendors pv
      where pv.property_id = consumable_flags.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

create policy "Vendors can view own raised flags"
  on public.consumable_flags for select
  using (vendor_id = auth.uid());

create policy "Admin manages consumable flags"
  on public.consumable_flags for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- === admin read access to properties/bookings ===
-- Needed to show property name / arrival date on the packing dashboard.
-- packages/catalogue_items already have a public non-alcohol read policy
-- that covers admin too, so nothing extra is needed there.

create policy "Admin can view all properties"
  on public.properties for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

create policy "Admin can view all bookings"
  on public.bookings for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );
