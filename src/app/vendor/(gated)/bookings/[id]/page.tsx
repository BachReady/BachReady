import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDecryptedAccessInfo } from "@/lib/access-info";
import {
  markOrderCollected,
  markOrderDelivered,
  markTaskDone,
  raiseConsumableFlag,
  uploadTaskPhoto,
} from "./actions";
import { SubmitButton } from "@/components/submit-button";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string }>;

type TaskRunRow = {
  id: string;
  done: boolean;
  photo_url: string | null;
  photo_status: "none" | "uploaded" | "approved" | "rejected";
  checklist_templates: {
    label: "cleaning" | "inspection" | "security";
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
  order_lines: OrderLineRow[];
};

type HostConsumableOption = {
  id: string;
  name: string;
};

const PHOTO_STATUS_LABEL: Record<string, string> = {
  uploaded: "Waiting for review",
  approved: "Approved",
  rejected: "Rejected — please re-upload",
};

const PHOTO_STATUS_STYLE: Record<string, string> = {
  uploaded: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  received: "Being packed",
  packed: "Ready for collection",
  collected: "Collected — deliver to property",
  delivered: "Delivered",
};

export default async function VendorBookingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, guest_name, arrival_at, departure_at, property_id")
    .eq("id", id)
    .single();

  if (!booking) notFound();

  const { data: taskRows } = await supabase
    .from("task_runs")
    .select(
      "id, done, photo_url, photo_status, checklist_templates(label, item_text, requires_photo, sort_order)",
    )
    .eq("booking_id", id);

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

  const cleaning = sorted.filter(
    (t) => t.checklist_templates?.label === "cleaning",
  );
  const inspection = sorted.filter(
    (t) => t.checklist_templates?.label === "inspection",
  );
  const security = sorted.filter(
    (t) => t.checklist_templates?.label === "security",
  );

  const accessInfo = await getDecryptedAccessInfo(booking.property_id);

  const { data: orderRow } = await supabase
    .from("orders")
    .select(
      "id, status, order_lines(id, quantity, packages(name), catalogue_items(name))",
    )
    .eq("booking_id", id)
    .maybeSingle();

  const order = orderRow as unknown as OrderRow | null;

  const { data: hostConsumableRows } = await supabase
    .from("host_consumables")
    .select("id, name")
    .order("name");

  const hostConsumables = (hostConsumableRows ?? []) as HostConsumableOption[];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/vendor" className="text-sm text-neutral-500">
          &larr; Your properties
        </Link>
        <h1 className="mt-1 text-xl font-semibold">{booking.guest_name}</h1>
        <p className="text-sm text-neutral-500">
          {booking.arrival_at} &rarr; {booking.departure_at}
        </p>
      </div>

      {error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      <TaskSection
        title="Cleaning"
        tasks={cleaning}
        bookingId={booking.id}
        propertyId={booking.property_id}
      />
      <TaskSection
        title="Inspection"
        tasks={inspection}
        bookingId={booking.id}
        propertyId={booking.property_id}
      />
      <TaskSection
        title="Security"
        tasks={security}
        bookingId={booking.id}
        propertyId={booking.property_id}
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
                <span className="text-neutral-500">Key box / garage:</span>{" "}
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

      {order && <OrderSection order={order} bookingId={booking.id} />}

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">
          Running low on something?
        </h2>
        <form
          action={raiseConsumableFlag.bind(
            null,
            booking.property_id,
            booking.id,
          )}
          className="flex flex-wrap items-end gap-2"
        >
          <label className="flex flex-col gap-1 text-sm">
            Item
            <select
              name="host_consumable_id"
              required
              className="rounded border border-neutral-300 px-3 py-2"
            >
              <option value="">Choose an item</option>
              {hostConsumables.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm">
            Note (optional)
            <input
              name="note"
              placeholder="e.g. only one left"
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <SubmitButton className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Flag it
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}

function OrderSection({
  order,
  bookingId,
}: {
  order: OrderRow;
  bookingId: string;
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">Guest order</h2>
        <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          {ORDER_STATUS_LABEL[order.status]}
        </span>
      </div>

      <ul className="mb-4 flex flex-col gap-2">
        {order.order_lines.map((line) => (
          <li key={line.id} className="text-sm">
            {line.quantity}&times;{" "}
            {line.packages?.name ?? line.catalogue_items?.name}
          </li>
        ))}
      </ul>

      {order.status === "packed" && (
        <form action={markOrderCollected.bind(null, order.id, bookingId)}>
          <SubmitButton className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Mark collected
          </SubmitButton>
        </form>
      )}
      {order.status === "collected" && (
        <form action={markOrderDelivered.bind(null, order.id, bookingId)}>
          <SubmitButton className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Mark delivered
          </SubmitButton>
        </form>
      )}
    </section>
  );
}

function TaskSection({
  title,
  tasks,
  bookingId,
  propertyId,
}: {
  title: string;
  tasks: (TaskRunRow & { signedUrl: string | null })[];
  bookingId: string;
  propertyId: string;
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-medium text-neutral-700">{title}</h2>
      <ul className="flex flex-col gap-3">
        {tasks.map((t) => (
          <li
            key={t.id}
            className="rounded border border-neutral-100 bg-neutral-50 p-3"
          >
            <p className="mb-2 text-sm">{t.checklist_templates?.item_text}</p>

            {!t.checklist_templates?.requires_photo ? (
              <form action={markTaskDone.bind(null, bookingId, t.id, t.done)}>
                <SubmitButton
                  className={`rounded px-3 py-1 text-xs font-medium ${
                    t.done
                      ? "bg-green-100 text-green-800"
                      : "bg-neutral-200 text-neutral-600"
                  }`}
                >
                  {t.done ? "Done" : "Mark done"}
                </SubmitButton>
              </form>
            ) : (
              <div className="flex flex-col gap-2">
                {t.photo_status !== "none" && (
                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${PHOTO_STATUS_STYLE[t.photo_status]}`}
                  >
                    {PHOTO_STATUS_LABEL[t.photo_status]}
                  </span>
                )}
                {t.signedUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.signedUrl}
                    alt=""
                    className="h-32 w-32 rounded object-cover"
                  />
                )}
                {t.photo_status !== "approved" && (
                  <form
                    action={uploadTaskPhoto.bind(
                      null,
                      propertyId,
                      bookingId,
                      t.id,
                    )}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="file"
                      name="photo"
                      accept="image/*"
                      capture="environment"
                      required
                      className="text-xs"
                    />
                    <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
                      Upload
                    </SubmitButton>
                  </form>
                )}
              </div>
            )}
          </li>
        ))}
        {tasks.length === 0 && (
          <p className="text-sm text-neutral-500">No items.</p>
        )}
      </ul>
    </section>
  );
}
