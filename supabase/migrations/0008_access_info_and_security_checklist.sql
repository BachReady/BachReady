-- Property access-info (door/alarm/key-box codes, HVAC instructions) and
-- a "security" checklist category for departure checks.
--
-- Encryption happens at the application layer (Node crypto, AES-256-GCM),
-- never in Postgres — these columns hold ciphertext only. The key lives
-- in an environment variable that never touches the database, so even
-- someone with raw database access (e.g. the Supabase SQL editor, which
-- runs as a superuser and bypasses RLS entirely) sees only opaque text.
-- RLS below governs who can request the row at all; encryption is the
-- second, independent layer on top of that.

create table public.property_access_info (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references public.properties (id) on delete cascade,
  door_code_encrypted text,
  alarm_code_encrypted text,
  key_box_code_encrypted text,
  hvac_instructions_encrypted text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.property_access_info enable row level security;

create policy "PM manages own property access info"
  on public.property_access_info for all
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_access_info.property_id and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = property_access_info.property_id and p.account_id = auth.uid()
    )
  );

-- Vendor visibility is time-boxed to their actual booking window, not
-- the whole life of the property_vendors assignment — a vendor with a
-- long-running relationship to a property shouldn't be able to look up
-- door codes weeks before or after an actual visit. Window: from 2 days
-- before arrival (prep) through 1 day after departure (covers the
-- "property secured" departure checklist, which needs the alarm code
-- again on the way out).
create policy "Assigned vendors can view access info during their booking window"
  on public.property_access_info for select
  using (
    exists (
      select 1 from public.bookings b
      join public.property_vendors pv on pv.property_id = b.property_id
      where b.property_id = property_access_info.property_id
        and pv.account_id = auth.uid()
        and pv.active = true
        and current_date between (b.arrival_at - interval '2 days')::date
          and (b.departure_at + interval '1 day')::date
    )
  );

-- === property_access_log ===
-- Every time access info is decrypted for display — PM or vendor — an
-- entry is written here. No carve-outs: the PM's own routine views are
-- logged too, since a log with exceptions is a weaker record if it's
-- ever needed to reconstruct who saw a code.

create table public.property_access_log (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  viewed_at timestamptz not null default now()
);

alter table public.property_access_log enable row level security;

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
        select 1 from public.bookings b
        join public.property_vendors pv on pv.property_id = b.property_id
        where b.property_id = property_access_log.property_id
          and pv.account_id = auth.uid()
          and pv.active = true
          and current_date between (b.arrival_at - interval '2 days')::date
            and (b.departure_at + interval '1 day')::date
      )
    )
  );

create policy "PM can view own property's access log"
  on public.property_access_log for select
  using (
    exists (
      select 1 from public.properties p
      where p.id = property_access_log.property_id and p.account_id = auth.uid()
    )
  );

-- === security checklist category ===

do $$
declare
  existing_check text;
begin
  select conname into existing_check
  from pg_constraint
  where conrelid = 'public.checklist_templates'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%label%';

  if existing_check is not null then
    execute format('alter table public.checklist_templates drop constraint %I', existing_check);
  end if;
end $$;

alter table public.checklist_templates
  add constraint checklist_templates_label_check
  check (label in ('cleaning', 'inspection', 'security'));
