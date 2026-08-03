-- Visit rework, item 1: the `visits` table and the RLS foundation for the
-- fulfiller sequence screen. See bachready-rework-spec.md.
--
-- Two things the spec doc doesn't cover, decided in conversation:
--
-- 1. Subscription gating: `properties.subscribed` is a plain flag (no
--    billing exists yet, Milestone 4/Stripe is still separate). A visit's
--    readiness requirement is NOT resolved once at insert — visits can be
--    created weeks ahead (future iCal sync), so a host subscribing after
--    a visit already exists must still get readiness on that visit.
--    `visits.requires_readiness` stays null while the visit is pending;
--    the app reads the effective value as
--    `visits.requires_readiness ?? properties.subscribed` for as long as
--    status = 'pending', and only writes a concrete value once, at
--    completion, freezing history.
--
-- 2. Fulfiller != roster: `property_vendors` is a standing PM-managed
--    roster relationship. It stays that (auto-assignment source,
--    reassignment options, "which unclaimed jobs can I see to claim"),
--    but it stops being the access gate for actually doing a job — that
--    moves to `visits.fulfiller_id`, because BachReady staff covering an
--    unclaimed visit will often have no property_vendors row at all.

-- === properties: subscription flag ===

alter table public.properties
  add column subscribed boolean not null default false;

-- === visits ===

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  fulfiller_id uuid references public.accounts (id) on delete set null,
  scheduled_for date not null,
  status text not null default 'pending' check (status in ('pending', 'completed')),
  requires_readiness boolean,
  cleared_bachready boolean,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.visits enable row level security;

create policy "PMs manage visits on own properties"
  on public.visits for all
  using (
    exists (
      select 1 from public.properties p
      where p.id = visits.property_id and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = visits.property_id and p.account_id = auth.uid()
    )
  );

create policy "Admin manages all visits"
  on public.visits for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- Roster visibility: a vendor with a standing property_vendors row can
-- see all visits at that property (claimed or not) — this is how
-- unclaimed jobs surface to claim, and how a claimed vendor sees their
-- own upcoming work before this policy is superseded by the fulfiller
-- policy below.
create policy "Rostered vendors can view visits on their properties"
  on public.visits for select
  using (
    exists (
      select 1 from public.property_vendors pv
      where pv.property_id = visits.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

-- Claiming: only an unclaimed visit, only by a rostered vendor at that
-- property, and the with-check pins it to exactly "set fulfiller_id to
-- yourself, touch nothing else" — status/requires_readiness/
-- cleared_bachready/completed_at must all still be in their untouched
-- default state, so a claim call can't smuggle in a completion at the
-- same time.
create policy "Rostered vendors can claim unclaimed visits"
  on public.visits for update
  using (
    fulfiller_id is null
    and exists (
      select 1 from public.property_vendors pv
      where pv.property_id = visits.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  )
  with check (
    fulfiller_id = auth.uid()
    and status = 'pending'
    and requires_readiness is null
    and cleared_bachready is null
    and completed_at is null
  );

-- A fulfiller (claimed vendor, or BachReady staff/admin assigned to
-- cover) sees and progresses exactly their own visit — this is the
-- policy that makes covering staff work without any property_vendors row.
create policy "Fulfillers can view their claimed visits"
  on public.visits for select
  using (fulfiller_id = auth.uid());

create policy "Fulfillers can update their claimed visit"
  on public.visits for update
  using (fulfiller_id = auth.uid())
  with check (fulfiller_id = auth.uid());

-- === sync orders.assigned_vendor_id from visits.fulfiller_id ===
--
-- orders/order_lines RLS is already fulfiller-pinned
-- (assigned_vendor_id = auth.uid()) but nothing in app code writes that
-- column today. Rather than touch orders/order_lines RLS at all, keep
-- assigned_vendor_id in sync with whatever visit currently owns the
-- booking, the same "trigger, not app code" pattern as the package
-- explosion (0007) and stock decrement (0009) triggers. Note this is
-- forward-only: if an order is created *after* a visit's fulfiller is
-- already set, this trigger won't have fired for it — the future
-- order-creation path (Milestone 4 webhook) should read the visit's
-- current fulfiller_id directly rather than relying on this alone.
create or replace function public.sync_order_assigned_vendor_from_visit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.booking_id is not null then
    update public.orders
    set assigned_vendor_id = new.fulfiller_id
    where booking_id = new.booking_id;
  end if;
  return new;
end;
$$;

create trigger on_visit_fulfiller_sync_order
  after insert or update of fulfiller_id, booking_id on public.visits
  for each row
  execute function public.sync_order_assigned_vendor_from_visit();

-- === task_runs: replace property_vendors gate with visits.fulfiller_id ===

drop policy "Assigned vendors can view task runs on own visits" on public.task_runs;
drop policy "Assigned vendors can update task runs on own visits" on public.task_runs;

create policy "Fulfillers can view task runs on their visits"
  on public.task_runs for select
  using (
    exists (
      select 1 from public.visits v
      where v.booking_id = task_runs.booking_id
        and v.fulfiller_id = auth.uid()
    )
  );

-- Same self-approval guard as before (can't set photo_status to
-- approved/rejected, set reviewed_by, or flip `done` on a photo-required
-- item themselves), now scoped to the visit's fulfiller instead of any
-- roster vendor for the property.
create policy "Fulfillers can update task runs on their visits"
  on public.task_runs for update
  using (
    exists (
      select 1 from public.visits v
      where v.booking_id = task_runs.booking_id
        and v.fulfiller_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.visits v
      where v.booking_id = task_runs.booking_id
        and v.fulfiller_id = auth.uid()
    )
    and photo_status in ('none', 'uploaded')
    and reviewed_by is null
    and (
      done = false
      or exists (
        select 1 from public.checklist_templates ct
        where ct.id = task_runs.checklist_template_id
          and ct.requires_photo = false
      )
    )
  );

-- === property_access_info / property_access_log: same swap ===

drop policy "Assigned vendors can view access info during their booking window" on public.property_access_info;

create policy "Fulfillers can view access info for their pending visit"
  on public.property_access_info for select
  using (
    exists (
      select 1 from public.visits v
      where v.property_id = property_access_info.property_id
        and v.fulfiller_id = auth.uid()
        and v.status = 'pending'
    )
  );

drop policy "Users can log their own access-info views" on public.property_access_log;

create policy "Users can log their own access-info views"
  on public.property_access_log for insert
  with check (
    account_id = auth.uid()
    and (
      exists (
        select 1 from public.properties p
        where p.id = property_access_log.property_id and p.account_id = auth.uid()
      )
      or exists (
        select 1 from public.visits v
        where v.property_id = property_access_log.property_id
          and v.fulfiller_id = auth.uid()
          and v.status = 'pending'
      )
    )
  );

-- === storage.objects (task-photos): same swap ===

drop policy "Assigned vendors can upload task photos" on storage.objects;
drop policy "Assigned vendors can view own task photos" on storage.objects;

create policy "Fulfillers can upload task photos for their pending visit"
  on storage.objects for insert
  with check (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.visits v
      where v.fulfiller_id = auth.uid()
        and v.status = 'pending'
        and v.property_id::text = (storage.foldername(name))[1]
    )
  );

-- Not restricted to pending: a fulfiller keeps seeing photos they took
-- after their visit completes.
create policy "Fulfillers can view task photos for their visits"
  on storage.objects for select
  using (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.visits v
      where v.fulfiller_id = auth.uid()
        and v.property_id::text = (storage.foldername(name))[1]
    )
  );

-- === consumable_flags: same swap ===

drop policy "Assigned vendors can raise consumable flags" on public.consumable_flags;

create policy "Fulfillers can raise consumable flags on their pending visit"
  on public.consumable_flags for insert
  with check (
    vendor_id = auth.uid()
    and exists (
      select 1 from public.visits v
      where v.property_id = consumable_flags.property_id
        and v.fulfiller_id = auth.uid()
        and v.status = 'pending'
    )
  );

-- === properties / bookings / checklist_templates: additive fulfiller access ===
--
-- These keep their existing property_vendors-based policy (roster
-- visibility, e.g. browsing to claim) and gain a second, independent
-- permissive policy so a covering fulfiller with no roster row can still
-- see the property/booking/checklist context for the one visit they're
-- assigned to.

create policy "Fulfillers can view properties for their visits"
  on public.properties for select
  using (
    exists (
      select 1 from public.visits v
      where v.property_id = properties.id and v.fulfiller_id = auth.uid()
    )
  );

create policy "Fulfillers can view bookings for their visits"
  on public.bookings for select
  using (
    exists (
      select 1 from public.visits v
      where v.booking_id = bookings.id and v.fulfiller_id = auth.uid()
    )
  );

create policy "Fulfillers can view checklist templates for their visits"
  on public.checklist_templates for select
  using (
    exists (
      select 1 from public.visits v
      where v.property_id = checklist_templates.property_id and v.fulfiller_id = auth.uid()
    )
  );
