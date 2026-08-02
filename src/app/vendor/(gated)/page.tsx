import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Booking = {
  id: string;
  guest_name: string;
  arrival_at: string;
  departure_at: string;
  task_runs: { done: boolean }[];
};

type AssignmentRow = {
  id: string;
  properties: {
    id: string;
    name: string;
    suburb: string | null;
    region: string | null;
    bookings: Booking[];
  } | null;
};

export default async function VendorHomePage() {
  const supabase = await createClient();

  const { data } = await supabase
    .from("property_vendors")
    .select(
      "id, properties(id, name, suburb, region, bookings(id, guest_name, arrival_at, departure_at, task_runs(done)))",
    )
    .eq("active", true);

  const assignments = (data ?? []) as unknown as AssignmentRow[];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Your properties</h1>
        <p className="text-sm text-neutral-500">
          Properties you&apos;re assigned to, and their upcoming visits.
        </p>
      </div>

      <div className="flex flex-col gap-6">
        {assignments.map((assignment) => {
          const property = assignment.properties;
          if (!property) return null;
          return (
            <section
              key={assignment.id}
              className="rounded border border-neutral-200 bg-white p-4"
            >
              <p className="font-medium">{property.name}</p>
              <p className="mb-3 text-sm text-neutral-500">
                {[property.suburb, property.region]
                  .filter(Boolean)
                  .join(", ") || "No location set"}
              </p>

              <ul className="flex flex-col gap-2">
                {property.bookings.map((b) => {
                  const total = b.task_runs.length;
                  const done = b.task_runs.filter((t) => t.done).length;
                  return (
                    <li key={b.id}>
                      <Link
                        href={`/vendor/bookings/${b.id}`}
                        className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50 px-3 py-2 hover:border-neutral-300"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {b.guest_name}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {b.arrival_at} &rarr; {b.departure_at}
                          </p>
                        </div>
                        <span className="text-xs text-neutral-500">
                          {done}/{total} tasks done
                        </span>
                      </Link>
                    </li>
                  );
                })}
                {property.bookings.length === 0 && (
                  <p className="text-sm text-neutral-500">
                    No bookings yet.
                  </p>
                )}
              </ul>
            </section>
          );
        })}
        {assignments.length === 0 && (
          <p className="text-sm text-neutral-500">
            You&apos;re not assigned to any properties yet.
          </p>
        )}
      </div>
    </div>
  );
}
