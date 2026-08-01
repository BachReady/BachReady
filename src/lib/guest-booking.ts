import { createAdminClient } from "@/lib/supabase/admin";

const EXPIRY_DAYS_AFTER_DEPARTURE = 5;

export type GuestBooking = {
  id: string;
  guest_name: string;
  arrival_at: string;
  departure_at: string;
  property: {
    id: string;
    name: string;
    suburb: string | null;
    region: string | null;
  };
};

// The token in the URL is the access control (a bearer-token style link,
// per the spec) — not a Postgres session, so this looks the booking up
// with the admin client server-side rather than relying on RLS. Never
// call this from client code; the admin client must stay server-only.
export async function getBookingByToken(
  token: string,
): Promise<GuestBooking | null> {
  const admin = createAdminClient();

  const { data: booking } = await admin
    .from("bookings")
    .select(
      "id, guest_name, arrival_at, departure_at, property:properties(id, name, suburb, region)",
    )
    .eq("guest_link_token", token)
    .maybeSingle();

  if (!booking) return null;

  const expiresAt = new Date(booking.departure_at);
  expiresAt.setDate(expiresAt.getDate() + EXPIRY_DAYS_AFTER_DEPARTURE);
  if (expiresAt < new Date()) return null;

  return booking as unknown as GuestBooking;
}
