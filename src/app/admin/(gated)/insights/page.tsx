import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SubmitButton } from "@/components/submit-button";
import { markFlagOrdered, markFlagResolved } from "./actions";

type OrderLineRow = {
  quantity: number;
  unit_price_cents: number;
  unit_cost_price_cents: number | null;
  packages: { id: string; name: string } | null;
  catalogue_items: { id: string; name: string } | null;
};

type OrderRow = {
  id: string;
  status: "received" | "packed" | "collected" | "delivered";
  subtotal_cents: number;
  created_at: string;
  bookings: { guest_name: string } | null;
  order_lines: OrderLineRow[];
};

type FlagRow = {
  id: string;
  note: string | null;
  status: "open" | "ordered" | "resolved";
  raised_at: string;
  host_consumables: { name: string } | null;
};

type Stat = {
  name: string;
  count: number;
  revenueCents: number;
  costCents: number;
  hasMissingCost: boolean;
};

type OrderMargin = {
  id: string;
  guestName: string;
  createdAt: string;
  revenueCents: number;
  costCents: number;
  hasMissingCost: boolean;
};

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

const FLAG_STATUS_STYLE: Record<string, string> = {
  open: "text-neutral-500",
  ordered: "text-amber-700",
  resolved: "text-green-700",
};

export default async function InsightsPage() {
  // Cost (unit_cost_price_cents) is revoked from the `authenticated`
  // Postgres role at the column level (migration 0009) — every logged-in
  // user, admin included, is that same role, so margin can only be
  // computed here via the service-role client. Everything else on this
  // page still comes from the admin's own session further down.
  const admin = createAdminClient();

  const { data: orderRows } = await admin
    .from("orders")
    .select(
      "id, status, subtotal_cents, created_at, bookings(guest_name), order_lines(quantity, unit_price_cents, unit_cost_price_cents, packages(id, name), catalogue_items(id, name))",
    )
    .order("created_at", { ascending: false });

  const orders = (orderRows ?? []) as unknown as OrderRow[];

  const packageStats = new Map<string, Stat>();
  const itemStats = new Map<string, Stat>();
  const orderMargins: OrderMargin[] = [];

  for (const order of orders) {
    let orderCostCents = 0;
    let orderHasMissingCost = false;

    for (const line of order.order_lines) {
      const lineCostCents =
        line.unit_cost_price_cents === null
          ? 0
          : line.quantity * line.unit_cost_price_cents;
      const lineMissingCost = line.unit_cost_price_cents === null;
      if (lineMissingCost) orderHasMissingCost = true;
      orderCostCents += lineCostCents;

      const bucket = line.packages
        ? { map: packageStats, id: line.packages.id, name: line.packages.name }
        : line.catalogue_items
          ? {
              map: itemStats,
              id: line.catalogue_items.id,
              name: line.catalogue_items.name,
            }
          : null;
      if (!bucket) continue;

      const existing = bucket.map.get(bucket.id) ?? {
        name: bucket.name,
        count: 0,
        revenueCents: 0,
        costCents: 0,
        hasMissingCost: false,
      };
      existing.count += line.quantity;
      existing.revenueCents += line.quantity * line.unit_price_cents;
      existing.costCents += lineCostCents;
      existing.hasMissingCost = existing.hasMissingCost || lineMissingCost;
      bucket.map.set(bucket.id, existing);
    }

    orderMargins.push({
      id: order.id,
      guestName: order.bookings?.guest_name ?? "Unknown guest",
      createdAt: order.created_at,
      revenueCents: order.subtotal_cents,
      costCents: orderCostCents,
      hasMissingCost: orderHasMissingCost,
    });
  }

  const topPackages = [...packageStats.values()].sort(
    (a, b) => b.count - a.count,
  );
  const topItems = [...itemStats.values()].sort((a, b) => b.count - a.count);

  const supabase = await createClient();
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
          Most-ordered packages and items, order margin, and consumables
          vendors have flagged as running low.
        </p>
      </div>

      <StatSection title="Top packages" stats={topPackages} emptyText="No package orders yet." />
      <StatSection title="Top catalogue items" stats={topItems} emptyText="No item orders yet." />
      <OrderMarginSection orders={orderMargins} />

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
              {s.count} ordered &middot; {formatPrice(s.revenueCents)}{" "}
              revenue &middot; margin{" "}
              {formatPrice(s.revenueCents - s.costCents)}
              {s.hasMissingCost && (
                <span className="ml-1 text-amber-700">(partial — cost missing on some orders)</span>
              )}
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

function OrderMarginSection({ orders }: { orders: OrderMargin[] }) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-medium text-neutral-700">
        Margin by order
      </h2>
      <ul className="flex flex-col gap-2">
        {orders.map((o) => (
          <li
            key={o.id}
            className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50 px-3 py-2 text-sm"
          >
            <div>
              <span className="font-medium">{o.guestName}</span>{" "}
              <span className="text-xs text-neutral-400">
                {new Date(o.createdAt).toLocaleDateString()}
              </span>
            </div>
            <span className="text-neutral-500">
              {formatPrice(o.revenueCents)} revenue &middot; margin{" "}
              {formatPrice(o.revenueCents - o.costCents)}
              {o.hasMissingCost && (
                <span className="ml-1 text-amber-700">(partial — cost missing on some lines)</span>
              )}
            </span>
          </li>
        ))}
        {orders.length === 0 && (
          <p className="text-sm text-neutral-500">No orders yet.</p>
        )}
      </ul>
    </section>
  );
}
