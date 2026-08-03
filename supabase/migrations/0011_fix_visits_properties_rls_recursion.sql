-- Fix: same class of bug as 0003 and 0006 — `visits`' PM-ownership policy
-- queried `properties` (with RLS), and the new fulfiller-visibility
-- policy on `properties` (0010) queries `visits` (with RLS) right back.
-- Postgres detects the cycle as "infinite recursion detected in policy
-- for relation properties" (42P17) the moment a real user's request
-- evaluates both — confirmed via a real session token (demo-admin
-- reading task_runs / property_access_info), not just a clean migration
-- run.
--
-- Fix: reuse the same public.owns_property() SECURITY DEFINER function
-- 0003 already introduced for this exact purpose — it runs with the
-- function owner's privileges and so doesn't re-trigger RLS on
-- `properties`, breaking the cycle the same way 0003 did for
-- property_vendors.

drop policy "PMs manage visits on own properties" on public.visits;

create policy "PMs manage visits on own properties"
  on public.visits for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));
