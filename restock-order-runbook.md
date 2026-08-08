# Restock order manual-progression runbook

The consumables checklist auto-generates a `restock_orders` row (via
trigger) the moment a vendor submits with at least one item needing
stock. There's no admin depot dashboard for these yet — that's a
deliberate fast-follow — so until it exists, depot has to move each
order through its lifecycle by hand using the Supabase service role
(SQL editor or Table Editor, whichever is faster in the moment).

Lifecycle: `generated` → `packed` → `collected` → `delivered`.

- **generated → packed**: depot/admin only. There's no vendor
  self-service for this step (matches the same "received → packed"
  gap guest orders currently have, ahead of the packing dashboard).
- **packed → collected**: the vendor can normally do this themselves
  in the app (a "Hasn't been handed over yet? Confirm you have it"
  link appears on their visit page once status is `packed`) — only do
  this step by hand if depot needs to record the handoff directly.
- **collected → delivered**: same — normally vendor self-service once
  they've stocked the property, only do by hand if needed.

## 1. Find orders waiting on you

```sql
select ro.id, ro.status, ro.assigned_vendor_id, p.name as property_name, ro.created_at
from restock_orders ro
join properties p on p.id = ro.property_id
where ro.status <> 'delivered'
order by ro.created_at;
```

Run this periodically during the pilot — it's the only visibility
into new restock orders until the depot dashboard exists.

## 2. See what's actually on an order

```sql
select hc.name, hc.unit, rol.quantity
from restock_order_lines rol
join host_consumables hc on hc.id = rol.host_consumable_id
where rol.restock_order_id = '<order_id>';
```

This is what to physically pull and hand to the vendor.

## 3. Mark it packed (once physically ready for collection)

```sql
update restock_orders
set status = 'packed'
where id = '<order_id>';
```

`restock_order_lines.packed` exists per-line for parity with the guest
order schema, but nothing reads it yet (no per-line packing UI) — safe
to ignore during the pilot.

## 4. Mark it collected (only if the vendor didn't self-confirm)

```sql
update restock_orders
set status = 'collected',
    collected_at = now(),
    collected_by = '<depot_or_admin_account_id>'  -- nullable, but fill in if you have one
where id = '<order_id>';
```

Check current status first (query in step 1) — if the vendor already
tapped "confirm you have it" in the app, this is already done and
re-running it is harmless but unnecessary.

## 5. Mark it delivered (only if the vendor didn't self-confirm)

```sql
update restock_orders
set status = 'delivered',
    delivered_at = now()
where id = '<order_id>';
```

## Notes

- All of this runs as the Postgres superuser in the SQL editor, so RLS
  doesn't gate any of it — no need to worry about matching a specific
  account's permissions, just get the `id`/timestamps right.
- If SQL feels slower than clicking during a live pilot, the Supabase
  Table Editor works just as well for single-field flips — open
  `restock_orders`, filter by status, edit the `status` cell directly.
- `assigned_vendor_id` on the order is set automatically from the
  visit's fulfiller at generation time — useful for figuring out who
  to hand the restock to without a separate lookup.
