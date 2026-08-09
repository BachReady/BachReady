-- Fixes a live break introduced by 0024, caught immediately after
-- running it: the two vendor-ownership policies on catalogue_items and
-- packages reference order_lines/orders in their USING subquery, and
-- were left scoped to PUBLIC (no `to` clause) instead of `to
-- authenticated`. Postgres has to plan every applicable policy for
-- whichever role is running the query, including anon — and anon has no
-- table-level SELECT grant on order_lines at all. The result wasn't "no
-- rows visible," it was a hard permission-denied error on every
-- catalogue_items/packages query anon makes, with or without an embed —
-- confirmed live: even a bare `catalogue_items?select=id` failed. That's
-- the entire guest ordering page broken, not a visibility nuance.
--
-- Fix: scope both vendor-ownership policies (and the admin-bypass ones,
-- for the same reason, defensively — their accounts-only subquery
-- didn't fail here, but there is no scenario where anon should ever be
-- evaluating an admin-only policy either) to `to authenticated`. Once a
-- policy is scoped to a specific role, Postgres never plans or
-- privilege-checks it for a request running as a different role, so
-- anon stops touching order_lines/orders/accounts through these
-- policies entirely.

drop policy "Admin can view all packages" on public.packages;
drop policy "Vendor can view packages on own assigned orders" on public.packages;
drop policy "Admin can view all catalogue items" on public.catalogue_items;
drop policy "Vendor can view catalogue items on own orders" on public.catalogue_items;

create policy "Admin can view all packages"
  on public.packages for select
  to authenticated
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

create policy "Vendor can view packages on own assigned orders"
  on public.packages for select
  to authenticated
  using (
    exists (
      select 1 from public.order_lines ol
      join public.orders o on o.id = ol.order_id
      where ol.package_id = packages.id
      and o.assigned_vendor_id = auth.uid()
    )
  );

create policy "Admin can view all catalogue items"
  on public.catalogue_items for select
  to authenticated
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

create policy "Vendor can view catalogue items on own orders"
  on public.catalogue_items for select
  to authenticated
  using (
    exists (
      select 1 from public.order_lines ol
      join public.orders o on o.id = ol.order_id
      where ol.catalogue_item_id = catalogue_items.id
      and o.assigned_vendor_id = auth.uid()
    )
    or exists (
      select 1 from public.order_line_package_items olpi
      join public.order_lines ol on ol.id = olpi.order_line_id
      join public.orders o on o.id = ol.order_id
      where olpi.catalogue_item_id = catalogue_items.id
      and o.assigned_vendor_id = auth.uid()
    )
  );
