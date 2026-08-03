import { createClient } from "@/lib/supabase/server";
import { assignVisitFulfiller } from "./actions";

type VisitRow = {
  id: string;
  scheduled_for: string;
  properties: { name: string } | null;
  bookings: { guest_name: string } | null;
};

type StaffAccount = {
  id: string;
  email: string;
};

export default async function AdminUnclaimedVisitsPage() {
  const supabase = await createClient();

  const lookahead = new Date();
  lookahead.setDate(lookahead.getDate() + 1);
  const lookaheadDate = lookahead.toISOString().slice(0, 10);

  const { data: visitRows } = await supabase
    .from("visits")
    .select("id, scheduled_for, properties(name), bookings(guest_name)")
    .is("fulfiller_id", null)
    .eq("status", "pending")
    .lte("scheduled_for", lookaheadDate)
    .order("scheduled_for", { ascending: true });

  const visits = (visitRows ?? []) as unknown as VisitRow[];

  const { data: staffRows } = await supabase
    .from("accounts")
    .select("id, email")
    .in("role", ["vendor", "admin"])
    .order("email");

  const staff = (staffRows ?? []) as StaffAccount[];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Unclaimed visits</h1>
        <p className="text-sm text-neutral-500">
          Visits due within the next day with no fulfiller — BachReady's
          problem to solve, not the PM's. Assign staff or yourself to cover.
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {visits.map((v) => (
          <li
            key={v.id}
            className="flex items-center justify-between gap-3 rounded border border-neutral-200 bg-white px-4 py-3"
          >
            <div>
              <p className="text-sm font-medium">
                {v.properties?.name ?? "Unknown property"}
                {v.bookings?.guest_name ? ` · ${v.bookings.guest_name}` : ""}
              </p>
              <p className="text-xs text-red-600">
                Due {v.scheduled_for} &mdash; unclaimed
              </p>
            </div>
            <form
              action={assignVisitFulfiller.bind(null, v.id)}
              className="flex items-center gap-2"
            >
              <select
                name="fulfiller_id"
                required
                className="rounded border border-neutral-300 px-2 py-1 text-xs"
              >
                <option value="">Assign to&hellip;</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.email}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
              >
                Assign
              </button>
            </form>
          </li>
        ))}
        {visits.length === 0 && (
          <p className="text-sm text-neutral-500">
            Nothing unclaimed in the next day.
          </p>
        )}
      </ul>
    </div>
  );
}
