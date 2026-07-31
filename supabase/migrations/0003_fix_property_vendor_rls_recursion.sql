-- Fix: `properties` and `property_vendors` RLS policies each queried the
-- other table, creating a circular dependency. Postgres detects this as
-- "infinite recursion detected in policy for relation properties" (42P17)
-- the moment a real user's request evaluates both policies — the admin
-- key used during setup never hit this, since it bypasses RLS entirely.
--
-- Fix: property_vendors' ownership check now goes through a
-- SECURITY DEFINER function, which runs with the function owner's
-- privileges and so doesn't re-trigger RLS on `properties`. That breaks
-- the cycle — properties' vendor-visibility policy can still safely
-- query property_vendors, since property_vendors no longer queries
-- properties through RLS.

create or replace function public.owns_property(p_property_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id and p.account_id = auth.uid()
  );
$$;

drop policy "PMs manage vendor assignments on own properties" on public.property_vendors;

create policy "PMs manage vendor assignments on own properties"
  on public.property_vendors for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));
