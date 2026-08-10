-- Closes a gap the new PM dashboard's consumables-spend tile surfaced
-- live: host_consumables has row-level policies for 'vendor' and 'admin'
-- only (migration 0007) — no PM policy has ever existed, since this
-- table was built purely for the vendor's consumables-check dropdown
-- and the admin ops screen. Migration 0023's column grant
-- (price_cents, etc.) to `authenticated` is necessary but not
-- sufficient: RLS blocks the row entirely before the column grant is
-- even evaluated. Confirmed live — a real PM session joining
-- restock_order_lines to host_consumables got the line back but
-- host_consumables itself came back null.
--
-- host_consumables is a global catalog, not property-scoped data (like
-- catalogue_items), so this mirrors "Vendors can view host consumables"
-- exactly rather than an ownership-scoped policy — nothing about a
-- host_consumable row is PM-specific to restrict on. cost_price_cents
-- stays locked regardless, at the column level (migration 0023).

create policy "PMs can view host consumables"
  on public.host_consumables for select
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role in ('pm', 'owner'))
  );
