-- The only SELECT policy on accounts was "Users can view own account"
-- (id = auth.uid()) — no admin-blanket policy existed. Nothing needed one
-- before; the new admin/visits escalation screen is the first thing that
-- actually reads the accounts table by role rather than by id, and it
-- silently only returned the requesting admin's own row.
--
-- Same recursion class as 0003/0006/0011, caught before it shipped this
-- time: a policy defined ON accounts can't check role via a raw subquery
-- on accounts itself — that's self-referential the same way orders'
-- own-status check was in 0006. Fix: read the caller's role through a
-- SECURITY DEFINER function, which bypasses RLS on accounts instead of
-- re-triggering it.

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'
  );
$$;

create policy "Admin can view all accounts"
  on public.accounts for select
  using (public.is_admin());
