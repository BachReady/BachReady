import { notFound } from "next/navigation";
import { getBookingByToken } from "@/lib/guest-booking";
import { createClient } from "@/lib/supabase/server";
import { OrderTabs } from "./order-tabs";

type Params = Promise<{ token: string }>;

export default async function GuestOrderPage({
  params,
}: {
  params: Params;
}) {
  const { token } = await params;
  const booking = await getBookingByToken(token);

  if (!booking) notFound();

  const supabase = await createClient();
  const [{ data: packages }, { data: items }] = await Promise.all([
    supabase.from("packages").select("*").order("name"),
    // Explicit column list, not "*" — catalogue_items.cost_price_cents is
    // revoked from anon/authenticated entirely (migration 0009), and
    // requesting it via "*" throws a permission error rather than
    // silently omitting it, which would empty this whole page.
    supabase
      .from("catalogue_items")
      .select("id, name, unit, price_cents, category, is_local_nz, origin_story, contains_alcohol")
      .order("category, name"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">
          Welcome, {booking.guest_name}
        </h1>
        <p className="text-sm text-neutral-500">
          {booking.property.name}
          {booking.property.suburb ? `, ${booking.property.suburb}` : ""}
        </p>
        <p className="text-sm text-neutral-500">
          Arriving {booking.arrival_at} &middot; Departing{" "}
          {booking.departure_at}
        </p>
      </div>

      <OrderTabs packages={packages ?? []} items={items ?? []} />
    </div>
  );
}
