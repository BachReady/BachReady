-- Standing per-section PM notes ("double check the bedside drawers") and
-- the per-visit acknowledgement that gates the fulfiller's sequence
-- screen interstitial.
--
-- Two tables, matching the property/task_runs snapshot split already
-- used elsewhere: property_section_notes is the PM-owned standing
-- content (one per property+section, edited in place);
-- visit_section_acknowledgements is the per-visit fact of whether this
-- particular fulfiller has read it *this visit* — a fresh visit always
-- has zero ack rows, so a recurring note keeps surfacing until the PM
-- deletes it, exactly the "shows every visit until cleared" requirement.

create table public.property_section_notes (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  label text not null check (label in ('cleaning', 'inspection', 'security')),
  note text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, label)
);

alter table public.property_section_notes enable row level security;

create policy "PMs manage section notes on own properties"
  on public.property_section_notes for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

create policy "Rostered vendors can view section notes"
  on public.property_section_notes for select
  using (
    exists (
      select 1 from public.property_vendors pv
      where pv.property_id = property_section_notes.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

create policy "Fulfillers can view section notes for their visits"
  on public.property_section_notes for select
  using (
    exists (
      select 1 from public.visits v
      where v.property_id = property_section_notes.property_id
        and v.fulfiller_id = auth.uid()
    )
  );

create table public.visit_section_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  label text not null check (label in ('cleaning', 'inspection', 'security')),
  acknowledged_by uuid not null references public.accounts (id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  unique (visit_id, label)
);

alter table public.visit_section_acknowledgements enable row level security;

create policy "Fulfillers can acknowledge sections on their visits"
  on public.visit_section_acknowledgements for insert
  with check (
    acknowledged_by = auth.uid()
    and exists (
      select 1 from public.visits v
      where v.id = visit_section_acknowledgements.visit_id
        and v.fulfiller_id = auth.uid()
    )
  );

create policy "Fulfillers can view their own acknowledgements"
  on public.visit_section_acknowledgements for select
  using (acknowledged_by = auth.uid());

create policy "PMs can view acknowledgements on own properties"
  on public.visit_section_acknowledgements for select
  using (
    exists (
      select 1 from public.visits v
      where v.id = visit_section_acknowledgements.visit_id
        and public.owns_property(v.property_id)
    )
  );
