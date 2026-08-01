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
    supabase.from("catalogue_items").select("*").order("category, name"),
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
