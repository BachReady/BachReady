import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { claimVisit } from "./visit-actions";
import { SubmitButton } from "@/components/submit-button";

type VisitRow = {
  id: string;
  scheduled_for: string;
  booking_id: string | null;
  bookings: { guest_name: string } | null;
  properties: {
    name: string;
    suburb: string | null;
    region: string | null;
  } | null;
};

export default async function VendorHomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: mineRows } = await supabase
    .from("visits")
    .select(
      "id, scheduled_for, booking_id, bookings(guest_name), properties(name, suburb, region)",
    )
    .eq("fulfiller_id", user.id)
    .eq("status", "pending")
    .order("scheduled_for");

  const myVisits = (mineRows ?? []) as unknown as VisitRow[];

  const { data: rosterRows } = await supabase
    .from("property_vendors")
    .select("property_id")
    .eq("account_id", user.id)
    .eq("active", true);

  const propertyIds = (rosterRows ?? []).map((r) => r.property_id);

  let unclaimedVisits: VisitRow[] = [];
  if (propertyIds.length > 0) {
    const { data: unclaimedRows } = await supabase
      .from("visits")
      .select(
        "id, scheduled_for, booking_id, bookings(guest_name), properties(name, suburb, region)",
      )
      .in("property_id", propertyIds)
      .is("fulfiller_id", null)
      .eq("status", "pending")
      .order("scheduled_for");

    unclaimedVisits = (unclaimedRows ?? []) as unknown as VisitRow[];
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Today</h1>
        <p className="text-sm text-neutral-500">
          Your visits, and anything unclaimed at your properties.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-700">Your visits</h2>
        <div className="flex flex-col gap-2">
          {myVisits.map((v) => (
            <Link
              key={v.id}
              href={`/vendor/visits/${v.id}`}
              className="flex items-center justify-between rounded border border-neutral-200 bg-white px-4 py-3 hover:border-neutral-300"
            >
              <div>
                <p className="text-sm font-medium">
                  {v.properties?.name ?? "Unknown property"}
                  {v.bookings?.guest_name ? ` · ${v.bookings.guest_name}` : ""}
                </p>
                <p className="text-xs text-neutral-500">
                  {[v.properties?.suburb, v.properties?.region]
                    .filter(Boolean)
                    .join(", ") || "No location set"}
                </p>
              </div>
              <span className="text-xs text-neutral-500">
                {v.scheduled_for}
              </span>
            </Link>
          ))}
          {myVisits.length === 0 && (
            <p className="text-sm text-neutral-500">
              Nothing on your list today.
            </p>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-700">
          Unclaimed at your properties
        </h2>
        <div className="flex flex-col gap-2">
          {unclaimedVisits.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between rounded border border-neutral-200 bg-neutral-50 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium">
                  {v.properties?.name ?? "Unknown property"}
                  {v.bookings?.guest_name ? ` · ${v.bookings.guest_name}` : ""}
                </p>
                <p className="text-xs text-neutral-500">{v.scheduled_for}</p>
              </div>
              <form action={claimVisit.bind(null, v.id)}>
                <SubmitButton className="rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white">
                  Claim
                </SubmitButton>
              </form>
            </div>
          ))}
          {unclaimedVisits.length === 0 && (
            <p className="text-sm text-neutral-500">Nothing unclaimed.</p>
          )}
        </div>
      </section>
    </div>
  );
}
