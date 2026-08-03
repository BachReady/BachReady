-- Depot staff, not the vendor, are the authoritative record of an order
-- handoff — they're the ones physically handing it over. collected_by
-- records whichever account actually made the transition (depot's own
-- action, or the vendor-side fallback for when depot hasn't gotten to it
-- yet), so a missing-order dispute has a real record of who marked it
-- and when, the same audit-trail reasoning as property_access_log.
--
-- No RLS/grant changes needed: orders was never column-restricted the
-- way catalogue_items/host_consumables/order_lines were in 0009, and the
-- existing "Admin manages all orders" / "Vendor progresses own assigned
-- order status" policies already cover writing these two columns.

alter table public.orders
  add column collected_at timestamptz,
  add column collected_by uuid references public.accounts (id) on delete set null;
