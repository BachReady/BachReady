import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { markFlagOrdered, markFlagResolved } from "./actions";

type LineRow = {
  quantity: number;
  unit_price_cents: number;
  packages: { id: string; name: string } | null;
  catalogue_items: { id: string; name: string } | null;
};

type FlagRow = {
  id: string;
  note: string | null;
  status: "open" | "ordered" | "resolved";
  raised_at: string;
  host_consumables: { name: string } | null;
};

type Stat = { name: string; count: number; revenueCents: number };

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

const FLAG_STATUS_STYLE: Record<string, string> = {
  open: "text-neutral-500",
  ordered: "text-amber-700",
  resolved: "text-green-700",
};

export default async function InsightsPage() {
  const supabase = await createClient();

  const { data: lineRows } = await supabase
    .from("order_lines")
    .select(
      "quantity, unit_price_cents, packages(id, name), catalogue_items(id, name)",
    );

  const lines = (lineRows ?? []) as unknown as LineRow[];

  const packageStats = new Map<string, Stat>();
  const itemStats = new Map<string, Stat>();

  for (const line of lines) {
    if (line.packages) {
      const existing = packageStats.get(line.packages.id) ?? {
        name: line.packages.name,
        count: 0,
        revenueCents: 0,
      };
      existing.count += line.quantity;
      existing.revenueCents += line.quantity * line.unit_price_cents;
      packageStats.set(line.packages.id, existing);
    } else if (line.catalogue_items) {
      const existing = itemStats.get(line.catalogue_items.id) ?? {
        name: line.catalogue_items.name,
        count: 0,
        revenueCents: 0,
      };
      existing.count += line.quantity;
      existing.revenueCents += line.quantity * line.unit_price_cents;
      itemStats.set(line.catalogue_items.id, existing);
    }
  }

  const topPackages = [...packageStats.values()].sort(
    (a, b) => b.count - a.count,
  );
  const topItems = [...itemStats.values()].sort((a, b) => b.count - a.count);

  const { data: flagRows } = await supabase
    .from("consumable_flags")
    .select("id, note, status, raised_at, host_consumables(name)")
    .order("raised_at", { ascending: false });

  const flags = (flagRows ?? []) as unknown as FlagRow[];

  const flagGroups = new Map<string, FlagRow[]>();
  for (const flag of flags) {
    const key = flag.host_consumables?.name ?? "Unspecified";
    flagGroups.set(key, [...(flagGroups.get(key) ?? []), flag]);
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Demand insights</h1>
        <p className="text-sm text-neutral-500">
          Most-ordered packages and items, and consumables vendors have
          flagged as running low.
        </p>
      </div>

      <StatSection title="Top packages" stats={topPackages} emptyText="No package orders yet." />
      <StatSection title="Top catalogue items" stats={topItems} emptyText="No item orders yet." />

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">
          Consumable flags
        </h2>
        <div className="flex flex-col gap-4">
          {[...flagGroups.entries()].map(([itemName, groupFlags]) => (
            <div key={itemName}>
              <p className="mb-2 text-sm font-medium">{itemName}</p>
              <ul className="flex flex-col gap-2">
                {groupFlags.map((flag) => (
                  <li
                    key={flag.id}
                    className="flex items-center justify-between gap-3 rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm">{flag.note || "No note"}</p>
                      <p className="text-xs text-neutral-500">
                        {new Date(flag.raised_at).toLocaleDateString()}{" "}
                        &middot;{" "}
                        <span className={FLAG_STATUS_STYLE[flag.status]}>
                          {flag.status}
                        </span>
                      </p>
                    </div>
                    {flag.status !== "resolved" && (
                      <div className="flex gap-2">
                        {flag.status === "open" && (
                          <form action={markFlagOrdered.bind(null, flag.id)}>
                            <SubmitButton className="rounded bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                              Mark ordered
                            </SubmitButton>
                          </form>
                        )}
                        <form action={markFlagResolved.bind(null, flag.id)}>
                          <SubmitButton className="rounded bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
                            Mark resolved
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {flags.length === 0 && (
            <p className="text-sm text-neutral-500">
              No consumable flags yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function StatSection({
  title,
  stats,
  emptyText,
}: {
  title: string;
  stats: Stat[];
  emptyText: string;
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-medium text-neutral-700">{title}</h2>
      <ul className="flex flex-col gap-2">
        {stats.map((s) => (
          <li
            key={s.name}
            className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50 px-3 py-2 text-sm"
          >
            <span>{s.name}</span>
            <span className="text-neutral-500">
              {s.count} ordered &middot; {formatPrice(s.revenueCents)}
            </span>
          </li>
        ))}
        {stats.length === 0 && (
          <p className="text-sm text-neutral-500">{emptyText}</p>
        )}
      </ul>
    </section>
  );
}
