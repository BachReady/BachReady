-- Fix: the vendor UPDATE policy on `orders` checked the row's own
-- current status via a subquery on `orders` itself, self-referencing the
-- table the policy is defined on. Postgres can't evaluate that without
-- re-triggering the same policy, producing "infinite recursion detected
-- in policy for relation orders" (42P17) — the same class of bug as the
-- earlier properties/property_vendors recursion, just self-referential
-- this time instead of cross-table.
--
-- Fix: read the order's current status through a SECURITY DEFINER
-- function, which runs with the function owner's privileges and so
-- doesn't re-trigger RLS on `orders`.

create or replace function public.order_has_status(p_order_id uuid, p_status text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.orders o where o.id = p_order_id and o.status = p_status
  );
$$;

drop policy "Vendor progresses own assigned order status" on public.orders;

create policy "Vendor progresses own assigned order status"
  on public.orders for update
  using (assigned_vendor_id = auth.uid())
  with check (
    assigned_vendor_id = auth.uid()
    and (
      (status = 'collected' and public.order_has_status(orders.id, 'packed'))
      or (
        status = 'delivered'
        and delivered_at is not null
        and public.order_has_status(orders.id, 'collected')
      )
    )
  );
