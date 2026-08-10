-- Captures client type and a display name at signup, for cosmetic
-- labelling only (dashboard title). No new role, no owner/payer
-- separation, no approval workflow — 'owner' already exists in the
-- role check constraint (migration 0001) and already carries identical
-- permissions to 'pm' everywhere in RLS. This migration only adds what's
-- needed to actually let 'owner' start being assigned at signup and to
-- label the dashboard differently once it is.

alter table public.accounts
  add column display_name text;

-- Nullable and unbackfilled deliberately: existing accounts (demo-pm,
-- demo-vendor, admins) predate this and have no display name — the
-- dashboard falls back to the old generic title when it's null, so
-- this is a pure addition, not a breaking change for existing rows.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.accounts (id, email, role, must_change_password, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'role', 'pm'),
    coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, false),
    new.raw_user_meta_data ->> 'display_name'
  );
  return new;
end;
$$;

-- No RLS change needed: "Users can update non-identity fields on own
-- account" (migration 0002) already allows a user to update any column
-- except role/email on their own row, so display_name is already
-- editable later if ever needed — not building that UI now, just noting
-- the policy already covers it.
