import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { toggleOrderLinePacked } from "./actions";

type OrderLine = {
  id: string;
  quantity: number;
  unit_price_cents: number;
  packed: boolean;
  packages: { name: string } | null;
  catalogue_items: { name: string } | null;
};

type Order = {
  id: string;
  status: string;
  total_cents: number;
  bookings: {
    guest_name: string;
    arrival_at: string;
    properties: { name: string } | null;
  } | null;
  order_lines: OrderLine[];
};

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function PackingDashboardPage() {
  const supabase = await createClient();

  const { data } = await supabase
    .from("orders")
    .select(
      "id, status, total_cents, bookings(guest_name, arrival_at, properties(name)), order_lines(id, quantity, unit_price_cents, packed, packages(name), catalogue_items(name))",
    )
    .in("status", ["received", "packed"]);

  const orders = ((data ?? []) as unknown as Order[]).sort((a, b) =>
    (a.bookings?.arrival_at ?? "").localeCompare(b.bookings?.arrival_at ?? ""),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Packing</h1>
        <p className="text-sm text-neutral-500">
          Orders sorted by arrival date. An order moves to &ldquo;ready for
          collection&rdquo; once every item below is ticked.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {orders.map((order) => {
          const total = order.order_lines.length;
          const packed = order.order_lines.filter((l) => l.packed).length;
          return (
            <section
              key={order.id}
              className="rounded border border-neutral-200 bg-white p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {order.bookings?.properties?.name} &mdash;{" "}
                    {order.bookings?.guest_name}
                  </p>
                  <p className="text-sm text-neutral-500">
                    Arriving {order.bookings?.arrival_at} &middot;{" "}
                    {formatPrice(order.total_cents)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    order.status === "packed"
                      ? "bg-green-100 text-green-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {order.status === "packed"
                    ? "Ready for collection"
                    : `${packed}/${total} packed`}
                </span>
              </div>

              <ul className="flex flex-col gap-2">
                {order.order_lines.map((line) => (
                  <li
                    key={line.id}
                    className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
                  >
                    <span className="text-sm">
                      {line.quantity}&times;{" "}
                      {line.packages?.name ?? line.catalogue_items?.name}
                    </span>
                    <form
                      action={toggleOrderLinePacked.bind(
                        null,
                        order.id,
                        line.id,
                        line.packed,
                      )}
                    >
                      <SubmitButton
                        className={`rounded px-3 py-1 text-xs font-medium ${
                          line.packed
                            ? "bg-green-100 text-green-800"
                            : "bg-neutral-200 text-neutral-600"
                        }`}
                      >
                        {line.packed ? "Packed" : "Mark packed"}
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {orders.length === 0 && (
          <p className="text-sm text-neutral-500">
            No orders waiting to be packed.
          </p>
        )}
      </div>
    </div>
  );
}
