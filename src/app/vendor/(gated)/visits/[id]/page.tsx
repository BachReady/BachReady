import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDecryptedAccessInfo } from "@/lib/access-info";
import {
  markOrderCollected,
  markOrderDelivered,
  markRestockOrderCollected,
  markRestockOrderDelivered,
  submitConsumablesCheck,
} from "./actions";
import { markVisitComplete } from "../../visit-actions";
import { SubmitButton } from "@/components/submit-button";
import { SectionCard } from "./section-card";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string }>;

type TaskRunRow = {
  id: string;
  done: boolean;
  photo_url: string | null;
  photo_status: "none" | "uploaded" | "approved" | "rejected";
  checklist_templates: {
    label: "cleaning" | "readiness";
    item_text: string;
    requires_photo: boolean;
    sort_order: number;
  } | null;
};

type OrderLineRow = {
  id: string;
  quantity: number;
  packages: { name: string } | null;
  catalogue_items: { name: string } | null;
};

type OrderRow = {
  id: string;
  status: "received" | "packed" | "collected" | "delivered";
  collected_at: string | null;
  order_lines: OrderLineRow[];
};

type HostConsumableOption = {
  id: string;
  name: string;
  unit: string;
};

type ConsumableCheckLineRow = {
  id: string;
  quantity_needed: number | null;
  no_stock_required: boolean;
  host_consumables: { name: string } | null;
};

type ConsumableCheckRow = {
  id: string;
  submitted_at: string;
  consumable_check_lines: ConsumableCheckLineRow[];
};

type RestockOrderLineRow = {
  id: string;
  quantity: number;
  host_consumables: { name: string } | null;
};

type RestockOrderRow = {
  id: string;
  status: "generated" | "packed" | "collected" | "delivered";
  collected_at: string | null;
  restock_order_lines: RestockOrderLineRow[];
};

type VisitRow = {
  id: string;
  property_id: string;
  booking_id: string | null;
  status: "pending" | "completed";
  requires_readiness: boolean | null;
  scheduled_for: string;
  properties: { name: string; subscribed: boolean } | null;
  bookings: {
    id: string;
    guest_name: string;
    arrival_at: string;
    departure_at: string;
  } | null;
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  received: "Being packed",
  generated: "Being packed",
  packed: "Ready for collection",
  collected: "Collected — deliver to property",
  delivered: "Delivered",
};

export default async function VendorVisitPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: visitRow } = await supabase
    .from("visits")
    .select(
      "id, property_id, booking_id, status, requires_readiness, scheduled_for, properties(name, subscribed), bookings(id, guest_name, arrival_at, departure_at)",
    )
    .eq("id", id)
    .single();

  if (!visitRow) notFound();

  const visit = visitRow as unknown as VisitRow;
  const requiresReadiness =
    visit.requires_readiness ?? visit.properties?.subscribed ?? false;
  const booking = visit.bookings;

  let cleaning: (TaskRunRow & { signedUrl: string | null })[] = [];
  let readiness: (TaskRunRow & { signedUrl: string | null })[] = [];
  let order: OrderRow | null = null;
  let hostConsumables: HostConsumableOption[] = [];
  let consumableCheck: ConsumableCheckRow | null = null;
  let restockOrder: RestockOrderRow | null = null;
  let accessInfo = null;
  let notesByLabel: Record<string, string> = {};
  let ackedLabels = new Set<string>();

  if (booking) {
    const { data: taskRows } = await supabase
      .from("task_runs")
      .select(
        "id, done, photo_url, photo_status, checklist_templates(label, item_text, requires_photo, sort_order)",
      )
      .eq("booking_id", booking.id);

    const tasks = (taskRows ?? []) as unknown as TaskRunRow[];

    const withSignedUrls = await Promise.all(
      tasks.map(async (t) => {
        if (!t.photo_url) return { ...t, signedUrl: null };
        const { data } = await supabase.storage
          .from("task-photos")
          .createSignedUrl(t.photo_url, 600);
        return { ...t, signedUrl: data?.signedUrl ?? null };
      }),
    );

    const sorted = [...withSignedUrls].sort(
      (a, b) =>
        (a.checklist_templates?.sort_order ?? 0) -
        (b.checklist_templates?.sort_order ?? 0),
    );

    cleaning = sorted.filter((t) => t.checklist_templates?.label === "cleaning");
    readiness = sorted.filter(
      (t) => t.checklist_templates?.label === "readiness",
    );

    accessInfo = await getDecryptedAccessInfo(visit.property_id);

    const { data: orderRow } = await supabase
      .from("orders")
      .select(
        "id, status, collected_at, order_lines(id, quantity, packages(name), catalogue_items(name))",
      )
      .eq("booking_id", booking.id)
      .maybeSingle();

    order = orderRow as unknown as OrderRow | null;

    const { data: hostConsumableRows } = await supabase
      .from("host_consumables")
      .select("id, name, unit")
      .order("name");

    hostConsumables = (hostConsumableRows ?? []) as HostConsumableOption[];

    const { data: consumableCheckRow } = await supabase
      .from("consumable_checks")
      .select(
        "id, submitted_at, consumable_check_lines(id, quantity_needed, no_stock_required, host_consumables(name))",
      )
      .eq("visit_id", visit.id)
      .maybeSingle();

    consumableCheck = consumableCheckRow as unknown as ConsumableCheckRow | null;

    const { data: restockOrderRow } = await supabase
      .from("restock_orders")
      .select(
        "id, status, collected_at, restock_order_lines(id, quantity, host_consumables(name))",
      )
      .eq("visit_id", visit.id)
      .maybeSingle();

    restockOrder = restockOrderRow as unknown as RestockOrderRow | null;

    const { data: noteRows } = await supabase
      .from("property_section_notes")
      .select("label, note")
      .eq("property_id", visit.property_id);

    notesByLabel = Object.fromEntries(
      (noteRows ?? []).map((n) => [n.label, n.note]),
    );

    const { data: ackRows } = await supabase
      .from("visit_section_acknowledgements")
      .select("label")
      .eq("visit_id", visit.id);

    ackedLabels = new Set((ackRows ?? []).map((a) => a.label));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/vendor" className="text-sm text-neutral-500">
          &larr; Today
        </Link>
        <h1 className="mt-1 text-xl font-semibold">
          {visit.properties?.name ?? "Visit"}
        </h1>
        <p className="text-sm text-neutral-500">
          {visit.scheduled_for}
          {booking ? ` · ${booking.guest_name}` : ""}
        </p>
      </div>

      {error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      {!booking && (
        <p className="rounded border border-neutral-200 bg-white p-4 text-sm text-neutral-500">
          No collection or checklist attached to this visit yet.
        </p>
      )}

      {order && (
        <CollectionSection
          title="Collect from depot — Guest order"
          status={order.status}
          collectedAt={order.collected_at}
          lines={order.order_lines.map((line) => ({
            id: line.id,
            label: `${line.quantity}× ${line.packages?.name ?? line.catalogue_items?.name ?? "Item unavailable"}`,
          }))}
          collectedAction={markOrderCollected.bind(null, order.id, visit.id)}
          deliveredAction={markOrderDelivered.bind(null, order.id, visit.id)}
        />
      )}

      {cleaning.length > 0 && (
        <SectionCard
          title="Your clean"
          label="cleaning"
          tasks={cleaning}
          visitId={visit.id}
          propertyId={visit.property_id}
          note={notesByLabel.cleaning ?? null}
          acknowledged={ackedLabels.has("cleaning")}
        />
      )}

      {requiresReadiness && (
        <>
          <SectionCard
            title="BachReady — Readiness"
            label="readiness"
            tasks={readiness}
            visitId={visit.id}
            propertyId={visit.property_id}
            note={notesByLabel.readiness ?? null}
            acknowledged={ackedLabels.has("readiness")}
          />

          {accessInfo && (
            <section className="rounded border border-neutral-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">
                Property access
              </h2>
              <ul className="flex flex-col gap-1 text-sm">
                {accessInfo.doorCode && (
                  <li>
                    <span className="text-neutral-500">Door code:</span>{" "}
                    {accessInfo.doorCode}
                  </li>
                )}
                {accessInfo.alarmCode && (
                  <li>
                    <span className="text-neutral-500">Alarm code:</span>{" "}
                    {accessInfo.alarmCode}
                  </li>
                )}
                {accessInfo.keyBoxCode && (
                  <li>
                    <span className="text-neutral-500">
                      Key box / garage:
                    </span>{" "}
                    {accessInfo.keyBoxCode}
                  </li>
                )}
                {accessInfo.hvacInstructions && (
                  <li>
                    <span className="text-neutral-500">HVAC:</span>{" "}
                    {accessInfo.hvacInstructions}
                  </li>
                )}
              </ul>
            </section>
          )}

          {hostConsumables.length > 0 && (
            <section className="rounded border border-neutral-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">
                Consumables check
              </h2>
              {consumableCheck ? (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-neutral-500">
                    Submitted{" "}
                    {new Date(consumableCheck.submitted_at).toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {consumableCheck.consumable_check_lines.map((line) => (
                      <li
                        key={line.id}
                        className="flex items-center justify-between text-sm"
                      >
                        <span>{line.host_consumables?.name}</span>
                        <span
                          className={
                            line.no_stock_required
                              ? "text-green-700"
                              : "font-medium text-amber-700"
                          }
                        >
                          {line.no_stock_required
                            ? "Stocked"
                            : `${line.quantity_needed}× needed`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <form
                  action={submitConsumablesCheck.bind(null, visit.id)}
                  className="flex flex-col gap-3"
                >
                  <p className="text-xs text-neutral-500">
                    Check every item — enter how many are needed, or confirm
                    none are required.
                  </p>
                  <div className="flex flex-col gap-2">
                    {hostConsumables.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-2"
                      >
                        <span className="text-sm">
                          {item.name}
                          {item.unit ? ` (${item.unit})` : ""}
                        </span>
                        <div className="flex items-center gap-3">
                          <input
                            type="number"
                            name={`qty_${item.id}`}
                            min={0}
                            placeholder="Qty"
                            className="w-16 rounded border border-neutral-300 px-2 py-1 text-sm"
                          />
                          <label className="flex items-center gap-1 text-xs text-neutral-500">
                            <input type="checkbox" name={`none_${item.id}`} />
                            No stock needed
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                  <SubmitButton className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
                    Submit consumables check
                  </SubmitButton>
                </form>
              )}
            </section>
          )}

          {restockOrder && (
            <CollectionSection
              title="Collect from depot — Consumables restock"
              status={restockOrder.status}
              collectedAt={restockOrder.collected_at}
              lines={restockOrder.restock_order_lines.map((line) => ({
                id: line.id,
                label: `${line.quantity}× ${line.host_consumables?.name}`,
              }))}
              collectedAction={markRestockOrderCollected.bind(
                null,
                restockOrder.id,
                visit.id,
              )}
              deliveredAction={markRestockOrderDelivered.bind(
                null,
                restockOrder.id,
                visit.id,
              )}
            />
          )}
        </>
      )}

      {visit.status === "pending" && (
        <form action={markVisitComplete.bind(null, visit.id)}>
          <SubmitButton className="w-full rounded bg-neutral-900 px-4 py-3 text-sm font-medium text-white">
            {requiresReadiness ? "Mark property BachReady" : "Mark order stocked"}
          </SubmitButton>
        </form>
      )}

      {visit.status === "completed" && (
        <p className="rounded bg-green-50 p-3 text-sm text-green-800">
          {requiresReadiness
            ? "This visit is complete — property cleared as BachReady."
            : "This visit is complete — order stocked."}
        </p>
      )}
    </div>
  );
}

function CollectionSection({
  title,
  status,
  collectedAt,
  lines,
  collectedAction,
  deliveredAction,
}: {
  title: string;
  status: string;
  collectedAt: string | null;
  lines: { id: string; label: string }[];
  collectedAction: () => Promise<void>;
  deliveredAction: () => Promise<void>;
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">{title}</h2>
        <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          {ORDER_STATUS_LABEL[status] ?? status}
        </span>
      </div>

      <ul className="mb-4 flex flex-col gap-2">
        {lines.map((line) => (
          <li key={line.id} className="text-sm">
            {line.label}
          </li>
        ))}
      </ul>

      {status === "packed" && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-neutral-500">
            Depot will mark this collected when they hand it to you.
          </p>
          <form action={collectedAction}>
            <button
              type="submit"
              className="text-xs text-neutral-400 underline hover:text-neutral-600"
            >
              Hasn&apos;t been handed over yet? Confirm you have it
            </button>
          </form>
        </div>
      )}
      {status === "collected" && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-neutral-500">
            Collected
            {collectedAt
              ? ` at ${new Date(collectedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : ""}
          </p>
          <form action={deliveredAction}>
            <SubmitButton className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
              Mark delivered
            </SubmitButton>
          </form>
        </div>
      )}
    </section>
  );
}

