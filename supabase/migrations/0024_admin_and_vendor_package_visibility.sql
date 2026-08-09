-- Fixes a regression 0023 exposed rather than caused: packages and
-- catalogue_items have never had an admin-bypass select policy, or any
-- vendor-ownership policy at all. Both roles were silently relying on
-- the same guest-facing "Anyone can view non-alcohol ..." catch-all
-- (which has no role check) for their own visibility into these tables.
-- That was harmless while every row was visible to everyone, but 0023
-- added `retired = false` to that same catch-all, so retired rows
-- correctly disappeared from guest/PM browsing — and also, incorrectly,
-- from the admin packing dashboard and vendor visit page's view of
-- their OWN real order history, which has nothing to do with catalog
-- curation.
--
-- Verified live before writing this fix: a real admin session and a
-- real vendor session both got `packages: null` and every
-- `order_line_package_items[].catalogue_items: null` back for the two
-- Demo Beach House orders that reference the now-retired starter
-- packages — not a hypothetical, the packing dashboard shows this today
-- for the still-`packed` order.
--
-- Fix matches the ownership-scoped pattern used everywhere else in this
-- schema (e.g. "Vendor can view own assigned orders"): admin sees
-- everything regardless of retired/alcohol status; a vendor sees a
-- package or catalogue item's real name if it's part of one of their
-- own assigned orders, regardless of that item's current catalog
-- visibility. These are additional policies, not replacements — RLS
-- ORs every applicable policy for the same command, so this only adds
-- visibility, it doesn't narrow what the guest/PM policies already allow.

create policy "Admin can view all packages"
  on public.packages for select
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

create policy "Vendor can view packages on own assigned orders"
  on public.packages for select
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
  using (exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin'));

create policy "Vendor can view catalogue items on own orders"
  on public.catalogue_items for select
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
