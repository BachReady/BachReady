-- Milestone 2: vendor accounts, checklist execution, photo upload/review.
-- Adds just enough of `bookings` to give vendors something to check into —
-- the guest-facing booking link/ordering page itself is Milestone 3.

-- === accounts: forced password change support ===

alter table public.accounts
  add column must_change_password boolean not null default false;

-- Vendor logins are created by a PM (via the admin API, server-side only)
-- with a temporary password and this flag set. Regular PM signups never
-- set it, so it stays false for them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.accounts (id, email, role, must_change_password)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'role', 'pm'),
    coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, false)
  );
  return new;
end;
$$;

-- Security fix: Milestone 1's update policy let a user rewrite any column
-- on their own account row, including `role` — a signed-in vendor could
-- have promoted themselves to 'pm' with a raw API call. Replace it with a
-- narrower policy that only allows clearing must_change_password (needed
-- for the set-password screen below); role and email can't be changed by
-- the user themselves.
drop policy "Users can update own account" on public.accounts;

create policy "Users can update non-identity fields on own account"
  on public.accounts for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select a.role from public.accounts a where a.id = auth.uid())
    and email = (select a.email from public.accounts a where a.id = auth.uid())
  );

-- === property_vendors ===

create table public.property_vendors (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (property_id, account_id)
);

alter table public.property_vendors enable row level security;

create policy "PMs manage vendor assignments on own properties"
  on public.property_vendors for all
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_vendors.property_id
        and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = property_vendors.property_id
        and p.account_id = auth.uid()
    )
  );

create policy "Vendors can view own assignments"
  on public.property_vendors for select
  using (account_id = auth.uid());

-- Assigned vendors need read access to the property and its checklist
-- templates (to render the checklist), but never write access to either —
-- only the owning PM can edit those.

create policy "Assigned vendors can view property"
  on public.properties for select
  using (
    exists (
      select 1 from public.property_vendors pv
      where pv.property_id = properties.id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

create policy "Assigned vendors can view checklist templates"
  on public.checklist_templates for select
  using (
    exists (
      select 1 from public.property_vendors pv
      where pv.property_id = checklist_templates.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

-- === bookings ===

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  guest_name text not null,
  arrival_at date not null,
  departure_at date not null,
  guest_link_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);

alter table public.bookings enable row level security;

create policy "PMs manage bookings on own properties"
  on public.bookings for all
  using (
    exists (
      select 1 from public.properties p
      where p.id = bookings.property_id and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = bookings.property_id and p.account_id = auth.uid()
    )
  );

create policy "Assigned vendors can view bookings"
  on public.bookings for select
  using (
    exists (
      select 1 from public.property_vendors pv
      where pv.property_id = bookings.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

-- === task_runs ===

create table public.task_runs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  checklist_template_id uuid not null references public.checklist_templates (id) on delete cascade,
  done boolean not null default false,
  photo_url text,
  photo_status text not null default 'none' check (photo_status in ('none', 'uploaded', 'approved', 'rejected')),
  reviewed_by uuid references public.accounts (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.task_runs enable row level security;

-- PMs get full control (they snapshot task_runs when a booking is created,
-- and approve/reject photos) over task_runs on their own properties.
create policy "PMs manage task runs on own properties"
  on public.task_runs for all
  using (
    exists (
      select 1 from public.bookings b
      join public.properties p on p.id = b.property_id
      where b.id = task_runs.booking_id and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.bookings b
      join public.properties p on p.id = b.property_id
      where b.id = task_runs.booking_id and p.account_id = auth.uid()
    )
  );

-- Assigned vendors can update their own visit's task runs, but the check
-- below stops them from granting their own review: they can never set
-- photo_status to approved/rejected, set reviewed_by, or flip `done` on a
-- photo-required item themselves — that only happens through the PM's
-- policy above, once a photo is actually reviewed. This is the database
-- enforcing "a manager approves or rejects before the task counts as
-- done", not just app code.
create policy "Assigned vendors can update task runs on own visits"
  on public.task_runs for update
  using (
    exists (
      select 1 from public.bookings b
      join public.property_vendors pv on pv.property_id = b.property_id
      where b.id = task_runs.booking_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  )
  with check (
    exists (
      select 1 from public.bookings b
      join public.property_vendors pv on pv.property_id = b.property_id
      where b.id = task_runs.booking_id
        and pv.account_id = auth.uid()
        and pv.active = true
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

create policy "Assigned vendors can view task runs on own visits"
  on public.task_runs for select
  using (
    exists (
      select 1 from public.bookings b
      join public.property_vendors pv on pv.property_id = b.property_id
      where b.id = task_runs.booking_id
        and pv.account_id = auth.uid()
        and pv.active = true
    )
  );

-- === Storage: task photos ===

insert into storage.buckets (id, name, public)
values ('task-photos', 'task-photos', false)
on conflict (id) do nothing;

-- Object paths are "<property_id>/<filename>" — policies key off the
-- first path segment to scope access the same way the table policies do.

create policy "Assigned vendors can upload task photos"
  on storage.objects for insert
  with check (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.property_vendors pv
      where pv.account_id = auth.uid()
        and pv.active = true
        and pv.property_id::text = (storage.foldername(name))[1]
    )
  );

create policy "Assigned vendors can view own task photos"
  on storage.objects for select
  using (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.property_vendors pv
      where pv.account_id = auth.uid()
        and pv.active = true
        and pv.property_id::text = (storage.foldername(name))[1]
    )
  );

create policy "PMs can view task photos on own properties"
  on storage.objects for select
  using (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.properties p
      where p.account_id = auth.uid()
        and p.id::text = (storage.foldername(name))[1]
    )
  );
