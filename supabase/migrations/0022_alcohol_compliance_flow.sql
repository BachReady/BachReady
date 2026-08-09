-- Builds Feature Area 5 (BachReady_PM_Subscription_Platform_Spec_2.md) per
-- the Host Responsibility Policy (BachReady_Host_Responsibility_Policy_1.md).
-- BachReady does not hold an off-licence yet, and Policy §4.2 / Appendix D
-- explicitly leave the core reasonable-steps question (s59(3) of the Sale
-- and Supply of Alcohol Act 2012, for an unattended custodial-delivery
-- model) open pending legal counsel. Everything in this migration must
-- therefore ship disabled, with disablement enforced at the RLS layer —
-- not only in application code, which a future change could accidentally
-- bypass.
--
-- === Feature flag: DB-resident, not an env var ===
--
-- An env var can gate application code, but Postgres RLS cannot read one —
-- if the true on/off switch lived in .env, the RLS policy protecting
-- guests from ever seeing alcohol would need its own separate hardcoded
-- state, and the two could drift (app code says on, RLS still says off,
-- or worse, the reverse). A single DB-resident flag, read by both RLS and
-- application code through the same function, is the only way "one-line
-- change" is also true at the layer that actually has to be trusted.

create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.feature_flags (key, enabled) values ('alcohol_sales', false);

alter table public.feature_flags enable row level security;

-- Nobody reads or writes this table directly, not even via a granted
-- column — the only sanctioned access is the SECURITY DEFINER function
-- below (read) or the service role (flip it on, once legal signs off).
revoke all on public.feature_flags from anon, authenticated;

create or replace function public.alcohol_sales_enabled()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select enabled from public.feature_flags where key = 'alcohol_sales'),
    false
  );
$$;

grant execute on function public.alcohol_sales_enabled() to anon, authenticated;

-- === Close the gap: PM catalogue screen had no alcohol filter at all ===
--
-- The guest-facing policy already excluded contains_alcohol=true rows.
-- The PM-facing "PMs manage catalogue items" policy never did — its
-- `for all` using-clause had no alcohol condition, so a PM's own session
-- could already select every alcohol row with no flag to hide behind.
-- Both policies now route through the same flag function, so flipping it
-- on later is genuinely the one change it needs to be.

drop policy "Anyone can view non-alcohol catalogue items" on public.catalogue_items;

create policy "Anyone can view catalogue items respecting alcohol flag"
  on public.catalogue_items for select
  using (contains_alcohol = false or public.alcohol_sales_enabled());

drop policy "PMs manage catalogue items" on public.catalogue_items;

create policy "PMs manage catalogue items"
  on public.catalogue_items for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and (contains_alcohol = false or public.alcohol_sales_enabled())
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
    and contains_alcohol = false
  );

-- Write side is intentionally untouched by the flag: a PM should never be
-- able to set contains_alcohol=true themselves, flag on or off — that's
-- an ops/service-role-only action regardless of licence status.

-- === Two-point age declaration (Policy §3 / Appendix A) ===
--
-- Replaces the single alcohol_consent_at column from migration 0005,
-- which was never written to by any code (grep confirms zero references)
-- and modelled a single-declaration flow this policy supersedes.

alter table public.orders
  drop column alcohol_consent_at,
  add column alcohol_declaration_1_at timestamptz,
  add column alcohol_declaration_2_at timestamptz;

-- === Custody chain (Policy §4.1 / Appendix B) ===
--
-- An append-only event log, not a single mutable status column: Appendix
-- B's checklist and §8's recordkeeping requirement both describe
-- retaining evidence of each step (with a timestamp, and a photo for
-- placement), not just the current state. unique(order_id, event_type)
-- keeps each step a one-time record — a correction is an incident
-- (Appendix C), not a silent overwrite.
--
-- 'guest_checked_in' is included in the check constraint because it's
-- part of the policy's custody sequence, but nothing writes it yet: no
-- guest check-in / property-access-code mechanism exists in this codebase
-- at all yet (confirmed — only PM/vendor-facing access-info reveal exists
-- today, via property_access_info + property_access_log). Policy §4.1
-- requires that step to run through "the existing booking check-in flow,
-- not a separate alcohol-specific mechanism" — so building a bespoke
-- alcohol check-in step here would violate the policy it's meant to
-- implement. This column stays unwritten until that flow exists as its
-- own piece of work.

create table public.alcohol_order_custody_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  event_type text not null check (event_type in (
    'packed_at_depot',
    'collected_by_vendor',
    'placed_at_property',
    'property_secured',
    'guest_checked_in'
  )),
  occurred_at timestamptz not null default now(),
  recorded_by uuid references public.accounts (id) on delete set null,
  photo_url text,
  notes text,
  created_at timestamptz not null default now(),
  unique (order_id, event_type)
);

alter table public.alcohol_order_custody_events enable row level security;

create policy "Admin manages all custody events"
  on public.alcohol_order_custody_events for all
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'))
  with check (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

create policy "Vendor can view own order custody events"
  on public.alcohol_order_custody_events for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = alcohol_order_custody_events.order_id
      and o.assigned_vendor_id = auth.uid()
    )
  );

-- Depot packing and guest check-in are not vendor-performed steps (see
-- comment above) — a vendor can only record the three steps Appendix B's
-- SOP checklist actually assigns to them.
create policy "Vendor can record own order custody events"
  on public.alcohol_order_custody_events for insert
  with check (
    event_type in ('collected_by_vendor', 'placed_at_property', 'property_secured')
    and exists (
      select 1 from public.orders o
      where o.id = alcohol_order_custody_events.order_id
      and o.assigned_vendor_id = auth.uid()
    )
  );

-- === Incident logging (Policy §7 / Appendix C) ===
--
-- Fields match Appendix C's template exactly. order_id and property_id
-- are both nullable and independent (not a strict FK pair) because
-- Appendix C's own field is "Order ID / property" — some incidents (a
-- property security failure) may not be tied to a specific order.

create table public.alcohol_incident_reports (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null,
  order_id uuid references public.orders (id) on delete set null,
  property_id uuid references public.properties (id) on delete set null,
  nature text not null,
  description text not null,
  action_taken text,
  reported_by uuid not null references public.accounts (id) on delete restrict,
  escalated_to text,
  follow_up_required text,
  created_at timestamptz not null default now()
);

alter table public.alcohol_incident_reports enable row level security;

create policy "Admin manages all incident reports"
  on public.alcohol_incident_reports for all
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'))
  with check (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

-- Vendors can raise a report and see their own, matching §7's "logged
-- ... and escalated ... for review" flow — review and escalation itself
-- is an admin/office action, not something a vendor edits afterward.
create policy "Vendor can report incidents"
  on public.alcohol_incident_reports for insert
  with check (reported_by = auth.uid());

create policy "Vendor can view own reported incidents"
  on public.alcohol_incident_reports for select
  using (reported_by = auth.uid());
