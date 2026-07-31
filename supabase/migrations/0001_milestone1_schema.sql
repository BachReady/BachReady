-- Milestone 1: PM auth, property CRUD, checklist template editor.
-- Scope matches gsop-mvp-build-spec.md section 3, limited to the tables
-- Milestone 1 actually uses (accounts, properties, checklist_templates).
-- Other tables from the spec (bookings, task_runs, vendors, orders, etc.)
-- are added in later milestones.

create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'pm' check (role in ('pm', 'owner', 'vendor')),
  created_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  name text not null,
  suburb text,
  region text,
  created_at timestamptz not null default now()
);

create table public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  label text not null check (label in ('cleaning', 'inspection')),
  item_text text not null,
  requires_photo boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- New Supabase Auth signups get a matching row in public.accounts automatically,
-- defaulted to the 'pm' role since Milestone 1 only has property managers signing
-- up themselves (vendor accounts are created differently, in a later milestone).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.accounts (id, email, role)
  values (new.id, new.email, 'pm');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security: a PM can only ever see/edit their own account and the
-- properties + checklist items under it. This is enforced in the database
-- itself, not just in app code, so it holds even if a page has a bug.

alter table public.accounts enable row level security;
alter table public.properties enable row level security;
alter table public.checklist_templates enable row level security;

create policy "Users can view own account"
  on public.accounts for select
  using (id = auth.uid());

create policy "Users can update own account"
  on public.accounts for update
  using (id = auth.uid());

create policy "PMs manage own properties"
  on public.properties for all
  using (account_id = auth.uid())
  with check (account_id = auth.uid());

create policy "PMs manage checklist templates on own properties"
  on public.checklist_templates for all
  using (
    exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id
        and p.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id
        and p.account_id = auth.uid()
    )
  );
