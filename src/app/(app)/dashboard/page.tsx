import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Property = {
  id: string;
  name: string;
  suburb: string | null;
  region: string | null;
};

type NextBooking = {
  id: string;
  guest_name: string;
  arrival_at: string;
  departure_at: string;
};

type Visit = {
  id: string;
  status: "pending" | "completed";
  scheduled_for: string;
};

type TaskRunRow = {
  done: boolean;
  checklist_templates: { label: string } | null;
};

type RestockOrderRow = {
  restock_order_lines: {
    quantity: number;
    host_consumables: { price_cents: number | null } | null;
  }[];
};

type PropertyCard = {
  property: Property;
  nextBooking: NextBooking | null;
  visit: Visit | null;
  readinessDone: number;
  readinessTotal: number;
  photosAwaitingReview: number;
  spendCentsThisMonth: number;
};

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function visitStatusLabel(nextBooking: NextBooking | null, visit: Visit | null) {
  if (!nextBooking) return "No upcoming booking";
  if (!visit) return "Visit not scheduled yet";
  return visit.status === "completed" ? "Cleared as BachReady" : "Visit pending";
}

function visitStatusStyle(nextBooking: NextBooking | null, visit: Visit | null) {
  if (!nextBooking || !visit) return "bg-neutral-200 text-neutral-600";
  return visit.status === "completed"
    ? "bg-green-100 text-green-800"
    : "bg-amber-100 text-amber-800";
}

// Cosmetic only — same permissions, same data, same everything else for
// 'owner' and 'pm'. Falls back to the generic title for accounts that
// predate display_name (every account seeded before migration 0027).
function dashboardTitle(role: string | undefined, displayName: string | null | undefined) {
  if (!displayName) return "Dashboard";
  return role === "owner"
    ? `${displayName}'s BachReady Dashboard`
    : `${displayName} Management Dashboard`;
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: account } = user
    ? await supabase
        .from("accounts")
        .select("role, display_name")
        .eq("id", user.id)
        .single()
    : { data: null };

  const { data: propertiesData } = await supabase
    .from("properties")
    .select("id, name, suburb, region")
    .order("created_at", { ascending: false });

  const properties = (propertiesData ?? []) as Property[];

  const today = new Date().toISOString().slice(0, 10);
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  const startOfMonthIso = startOfMonth.toISOString();

  const cards: PropertyCard[] = await Promise.all(
    properties.map(async (property) => {
      const [{ data: bookingRows }, { data: photoRows }, { data: restockRows }] =
        await Promise.all([
          supabase
            .from("bookings")
            .select("id, guest_name, arrival_at, departure_at")
            .eq("property_id", property.id)
            .gte("arrival_at", today)
            .order("arrival_at", { ascending: true })
            .limit(1),
          // Photos awaiting review — scoped to this property but across all
          // its bookings, not just the next one, matching the /reviews
          // page's "photo_status = uploaded" definition of "awaiting review".
          supabase
            .from("task_runs")
            .select("id, bookings!inner(property_id)")
            .eq("photo_status", "uploaded")
            .eq("bookings.property_id", property.id),
          // Consumables spend uses host_consumables.price_cents (what the
          // host is billed), never cost_price_cents (what BachReady pays) —
          // that column is revoked from the authenticated role entirely
          // (migration 0009/0023), so requesting it here would error, not
          // silently leak. host_consumables/restock_orders never got a
          // `retired` concept (unlike catalogue_items/packages), so there's
          // nothing to filter out here — every restock line is real spend.
          supabase
            .from("restock_orders")
            .select(
              "id, restock_order_lines(quantity, host_consumables(price_cents))",
            )
            .eq("property_id", property.id)
            .gte("created_at", startOfMonthIso),
        ]);

      const nextBooking = ((bookingRows ?? [])[0] as NextBooking | undefined) ?? null;

      let visit: Visit | null = null;
      let readinessDone = 0;
      let readinessTotal = 0;

      if (nextBooking) {
        const [{ data: visitRows }, { data: taskRunRows }] = await Promise.all([
          supabase
            .from("visits")
            .select("id, status, scheduled_for")
            .eq("booking_id", nextBooking.id)
            .order("created_at", { ascending: false })
            .limit(1),
          supabase
            .from("task_runs")
            .select("done, checklist_templates(label)")
            .eq("booking_id", nextBooking.id),
        ]);

        visit = ((visitRows ?? [])[0] as Visit | undefined) ?? null;

        // Readiness is computed directly from task_runs, not from
        // visits.cleared_bachready — that flag is set unconditionally to
        // true on visit completion whenever readiness was required, with no
        // check that every readiness item actually finished, so it can't be
        // trusted as the readiness signal on its own.
        const readinessTasks = ((taskRunRows ?? []) as unknown as TaskRunRow[]).filter(
          (t) => t.checklist_templates?.label === "readiness",
        );
        readinessTotal = readinessTasks.length;
        readinessDone = readinessTasks.filter((t) => t.done).length;
      }

      const photosAwaitingReview = (photoRows ?? []).length;

      const spendCentsThisMonth = ((restockRows ?? []) as unknown as RestockOrderRow[]).reduce(
        (sum, order) =>
          sum +
          order.restock_order_lines.reduce(
            (lineSum, line) =>
              lineSum + line.quantity * (line.host_consumables?.price_cents ?? 0),
            0,
          ),
        0,
      );

      return {
        property,
        nextBooking,
        visit,
        readinessDone,
        readinessTotal,
        photosAwaitingReview,
        spendCentsThisMonth,
      };
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">
          {dashboardTitle(account?.role, account?.display_name)}
        </h1>
        <p className="text-sm text-neutral-500">
          Is your property BachReady for the next guest — and what has it cost
          you this month?
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li key={card.property.id}>
            <Link
              href={`/properties/${card.property.id}`}
              className="block rounded border border-neutral-200 bg-white p-4 hover:border-neutral-400"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{card.property.name}</p>
                  <p className="text-sm text-neutral-500">
                    {[card.property.suburb, card.property.region]
                      .filter(Boolean)
                      .join(", ") || "No location set"}
                  </p>
                </div>
                <span
                  className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${visitStatusStyle(card.nextBooking, card.visit)}`}
                >
                  {visitStatusLabel(card.nextBooking, card.visit)}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-neutral-500">Next arrival</p>
                  <p className="font-medium">
                    {card.nextBooking
                      ? `${card.nextBooking.guest_name} · ${card.nextBooking.arrival_at}`
                      : "None scheduled"}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500">Readiness</p>
                  <p className="font-medium">
                    {card.nextBooking
                      ? `${card.readinessDone}/${card.readinessTotal} done`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500">Photos awaiting review</p>
                  <p className="font-medium">{card.photosAwaitingReview}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Consumables spend this month</p>
                  <p className="font-medium">
                    {formatPrice(card.spendCentsThisMonth)}
                  </p>
                </div>
              </div>
            </Link>
          </li>
        ))}
        {cards.length === 0 && (
          <p className="text-sm text-neutral-500">
            No properties yet.{" "}
            <Link href="/properties" className="underline">
              Add your first one
            </Link>
            .
          </p>
        )}
      </ul>
    </div>
  );
}
