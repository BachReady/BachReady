import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  addChecklistItem,
  deleteChecklistItem,
  moveChecklistItem,
  saveSectionNote,
  toggleRequiresPhoto,
  toggleSubscribed,
  updateProperty,
} from "./actions";
import { deactivateVendor } from "./vendor-actions";
import { AddVendorForm } from "./add-vendor-form";
import { createBooking, reassignVisitFulfiller } from "./booking-actions";
import { getBaseUrl } from "@/lib/site-url";
import { updateAccessInfo } from "./access-info-actions";
import { getDecryptedAccessInfo } from "@/lib/access-info";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string }>;

type ChecklistItem = {
  id: string;
  item_text: string;
  requires_photo: boolean;
  sort_order: number;
  is_custom: boolean;
};

type VendorRow = {
  id: string;
  account_id: string;
  accounts: { email: string } | null;
};

type BookingRow = {
  id: string;
  guest_name: string;
  arrival_at: string;
  departure_at: string;
  guest_link_token: string;
  task_runs: { done: boolean }[];
};

type VisitRow = {
  id: string;
  scheduled_for: string;
  status: "pending" | "completed";
  fulfiller_id: string | null;
  bookings: { guest_name: string } | null;
};

type AccessLogRow = {
  id: string;
  viewed_at: string;
  accounts: { email: string; role: string } | null;
};

export default async function PropertyDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: property } = await supabase
    .from("properties")
    .select("id, name, suburb, region, subscribed")
    .eq("id", id)
    .single();

  if (!property) notFound();

  const { data: items } = await supabase
    .from("checklist_templates")
    .select("id, label, item_text, requires_photo, sort_order, is_custom")
    .eq("property_id", id)
    .order("sort_order", { ascending: true });

  const cleaning = (items ?? []).filter((i) => i.label === "cleaning");
  const readiness = (items ?? []).filter((i) => i.label === "readiness");

  const { data: noteRows } = await supabase
    .from("property_section_notes")
    .select("label, note")
    .eq("property_id", id);

  const notesByLabel = Object.fromEntries(
    (noteRows ?? []).map((n) => [n.label, n.note]),
  ) as Record<string, string>;

  const { data: vendorRows } = await supabase
    .from("property_vendors")
    .select("id, account_id, accounts(email)")
    .eq("property_id", id)
    .eq("active", true);

  const vendors = (vendorRows ?? []) as unknown as VendorRow[];

  const { data: bookingRows } = await supabase
    .from("bookings")
    .select(
      "id, guest_name, arrival_at, departure_at, guest_link_token, task_runs(done)",
    )
    .eq("property_id", id)
    .order("arrival_at", { ascending: false });

  const bookings = (bookingRows ?? []) as unknown as BookingRow[];
  const baseUrl = await getBaseUrl();

  const { data: visitRows } = await supabase
    .from("visits")
    .select("id, scheduled_for, status, fulfiller_id, bookings(guest_name)")
    .eq("property_id", id)
    .order("scheduled_for", { ascending: false });

  const visits = (visitRows ?? []) as unknown as VisitRow[];

  const accessInfo = await getDecryptedAccessInfo(property.id);

  const { data: accessLogRows } = await supabase
    .from("property_access_log")
    .select("id, viewed_at, accounts(email, role)")
    .eq("property_id", property.id)
    .order("viewed_at", { ascending: false })
    .limit(20);

  const accessLog = (accessLogRows ?? []) as unknown as AccessLogRow[];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/properties" className="text-sm text-neutral-500">
          &larr; Properties
        </Link>
        <h1 className="mt-1 text-xl font-semibold">{property.name}</h1>
      </div>

      {error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">
          Property details
        </h2>
        <form
          action={updateProperty.bind(null, property.id)}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="flex flex-col gap-1 text-sm">
            Name
            <input
              name="name"
              defaultValue={property.name}
              required
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Suburb
            <input
              name="suburb"
              defaultValue={property.suburb ?? ""}
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Region
            <input
              name="region"
              defaultValue={property.region ?? ""}
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
          >
            Save
          </button>
        </form>

        <form
          action={toggleSubscribed.bind(
            null,
            property.id,
            property.subscribed,
          )}
          className="mt-3"
        >
          <button
            type="submit"
            className={`rounded px-3 py-1.5 text-xs font-medium ${
              property.subscribed
                ? "bg-neutral-900 text-white"
                : "bg-neutral-200 text-neutral-600"
            }`}
          >
            {property.subscribed
              ? "Subscribed — readiness checks on"
              : "Not subscribed — guest provisioning only"}
          </button>
        </form>
      </section>

      <ChecklistSection
        propertyId={property.id}
        label="cleaning"
        title="Cleaning checklist"
        items={cleaning}
        note={notesByLabel.cleaning ?? ""}
      />
      <ChecklistSection
        propertyId={property.id}
        label="readiness"
        title="BachReady readiness checklist"
        items={readiness}
        note={notesByLabel.readiness ?? ""}
      />

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-1 text-sm font-medium text-neutral-700">
          Property access
        </h2>
        <p className="mb-3 text-xs text-neutral-500">
          Door code, alarm code, and key box are encrypted at rest.
          Assigned vendors can only see this within their booking window
          (2 days before arrival through 1 day after departure).
        </p>
        <form
          action={updateAccessInfo.bind(null, property.id)}
          className="mb-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Door code
              <input
                name="door_code"
                defaultValue={accessInfo?.doorCode ?? ""}
                className="rounded border border-neutral-300 px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Alarm code
              <input
                name="alarm_code"
                defaultValue={accessInfo?.alarmCode ?? ""}
                className="rounded border border-neutral-300 px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Key box / garage code
              <input
                name="key_box_code"
                defaultValue={accessInfo?.keyBoxCode ?? ""}
                className="rounded border border-neutral-300 px-3 py-2"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            HVAC instructions
            <textarea
              name="hvac_instructions"
              defaultValue={accessInfo?.hvacInstructions ?? ""}
              rows={2}
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
          >
            Save
          </button>
        </form>

        <h3 className="mb-2 text-xs font-medium text-neutral-500">
          Access log
        </h3>
        <ul className="flex flex-col gap-1">
          {accessLog.map((entry) => (
            <li key={entry.id} className="text-xs text-neutral-500">
              {entry.accounts?.email} ({entry.accounts?.role}) &mdash;{" "}
              {new Date(entry.viewed_at).toLocaleString()}
            </li>
          ))}
          {accessLog.length === 0 && (
            <p className="text-xs text-neutral-500">No views recorded yet.</p>
          )}
        </ul>
      </section>

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">Vendors</h2>

        <ul className="mb-4 flex flex-col gap-2">
          {vendors.map((v) => (
            <li
              key={v.id}
              className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
            >
              <span className="text-sm">{v.accounts?.email}</span>
              <form action={deactivateVendor.bind(null, property.id, v.id)}>
                <button
                  type="submit"
                  className="text-xs text-neutral-400 hover:text-red-600"
                >
                  Remove
                </button>
              </form>
            </li>
          ))}
          {vendors.length === 0 && (
            <p className="text-sm text-neutral-500">
              No vendor assigned yet.
            </p>
          )}
        </ul>

        <AddVendorForm propertyId={property.id} />
      </section>

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">
          Bookings
        </h2>

        <ul className="mb-4 flex flex-col gap-2">
          {bookings.map((b) => {
            const total = b.task_runs.length;
            const done = b.task_runs.filter((t) => t.done).length;
            const guestLink = `${baseUrl}/order/${b.guest_link_token}`;
            return (
              <li
                key={b.id}
                className="flex flex-col gap-2 rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{b.guest_name}</p>
                    <p className="text-xs text-neutral-500">
                      {b.arrival_at} &rarr; {b.departure_at}
                    </p>
                  </div>
                  <span className="text-xs text-neutral-500">
                    {done}/{total} tasks done
                  </span>
                </div>
                <p className="select-all rounded bg-white px-2 py-1 font-mono text-xs text-neutral-600">
                  {guestLink}
                </p>
              </li>
            );
          })}
          {bookings.length === 0 && (
            <p className="text-sm text-neutral-500">No bookings yet.</p>
          )}
        </ul>

        <form
          action={createBooking.bind(null, property.id)}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="flex flex-col gap-1 text-sm">
            Guest name
            <input
              name="guest_name"
              required
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Arrival
            <input
              name="arrival_at"
              type="date"
              required
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Departure
            <input
              name="departure_at"
              type="date"
              required
              className="rounded border border-neutral-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
          >
            Add booking
          </button>
        </form>
      </section>

      <section className="rounded border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium text-neutral-700">Visits</h2>

        <ul className="flex flex-col gap-2">
          {visits.map((v) => (
            <li
              key={v.id}
              className="flex items-center justify-between gap-3 rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {v.bookings?.guest_name ?? "Standalone visit"}
                </p>
                <p className="text-xs text-neutral-500">
                  {v.scheduled_for} &middot; {v.status}
                </p>
              </div>
              <form
                action={reassignVisitFulfiller.bind(null, property.id, v.id)}
                className="flex items-center gap-2"
              >
                <select
                  name="fulfiller_id"
                  defaultValue={v.fulfiller_id ?? ""}
                  className="rounded border border-neutral-300 px-2 py-1 text-xs"
                >
                  <option value="">Unclaimed</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.account_id} value={vendor.account_id}>
                      {vendor.accounts?.email}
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
            <p className="text-sm text-neutral-500">No visits yet.</p>
          )}
        </ul>
      </section>
    </div>
  );
}

function ChecklistSection({
  propertyId,
  label,
  title,
  items,
  note,
}: {
  propertyId: string;
  label: "cleaning" | "readiness";
  title: string;
  items: ChecklistItem[];
  note: string;
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-medium text-neutral-700">{title}</h2>
      {label === "readiness" && (
        <p className="mb-3 text-xs text-neutral-500">
          BachReady&apos;s six items are locked — every property carries the
          same standard. Add your own items below the line; those are yours
          to edit or remove.
        </p>
      )}

      <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3">
        <p className="mb-2 text-xs font-medium text-amber-800">
          Standing note for the fulfiller &mdash; shown every visit until you
          change or clear it
        </p>
        <form
          action={saveSectionNote.bind(null, propertyId, label)}
          className="flex flex-col gap-2"
        >
          <textarea
            name="note"
            defaultValue={note}
            rows={2}
            placeholder="e.g. Double check the bedside drawers are empty and the window sill is clean — missed last time."
            className="rounded border border-amber-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-fit rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white"
          >
            {note ? "Update note" : "Save note"}
          </button>
        </form>
      </div>

      <ul className="mb-4 flex flex-col gap-2">
        {items.map((item, index) => {
          // BachReady's own readiness items are locked at the RLS layer —
          // a PM can't edit or delete them there, so the controls that
          // would silently no-op are hidden here rather than shown and
          // failing quietly.
          const isLocked = label === "readiness" && !item.is_custom;
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded border border-neutral-100 bg-neutral-50 px-3 py-2"
            >
              <span className="text-sm">
                {item.item_text}
                {isLocked && (
                  <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-500">
                    BachReady default
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                {isLocked ? (
                  <span
                    className={`rounded px-2 py-1 text-xs font-medium ${
                      item.requires_photo
                        ? "bg-neutral-900 text-white"
                        : "bg-neutral-200 text-neutral-600"
                    }`}
                  >
                    {item.requires_photo
                      ? "Photo required"
                      : "No photo required"}
                  </span>
                ) : (
                  <>
                    <form
                      action={toggleRequiresPhoto.bind(
                        null,
                        propertyId,
                        item.id,
                        item.requires_photo,
                      )}
                    >
                      <button
                        type="submit"
                        className={`rounded px-2 py-1 text-xs font-medium ${
                          item.requires_photo
                            ? "bg-neutral-900 text-white"
                            : "bg-neutral-200 text-neutral-600"
                        }`}
                      >
                        {item.requires_photo
                          ? "Photo required"
                          : "No photo required"}
                      </button>
                    </form>
                    <form
                      action={moveChecklistItem.bind(
                        null,
                        propertyId,
                        label,
                        item.id,
                        "up",
                      )}
                    >
                      <button
                        type="submit"
                        disabled={index === 0}
                        className="rounded px-2 py-1 text-xs text-neutral-500 disabled:opacity-30"
                      >
                        ↑
                      </button>
                    </form>
                    <form
                      action={moveChecklistItem.bind(
                        null,
                        propertyId,
                        label,
                        item.id,
                        "down",
                      )}
                    >
                      <button
                        type="submit"
                        disabled={index === items.length - 1}
                        className="rounded px-2 py-1 text-xs text-neutral-500 disabled:opacity-30"
                      >
                        ↓
                      </button>
                    </form>
                    <form
                      action={deleteChecklistItem.bind(
                        null,
                        propertyId,
                        item.id,
                      )}
                    >
                      <button
                        type="submit"
                        className="rounded px-2 py-1 text-xs text-neutral-400 hover:text-red-600"
                      >
                        Remove
                      </button>
                    </form>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {items.length === 0 && (
          <p className="text-sm text-neutral-500">No items yet.</p>
        )}
      </ul>

      <form
        action={addChecklistItem.bind(null, propertyId, label)}
        className="flex gap-2"
      >
        <input
          name="item_text"
          placeholder={`Add ${label} item`}
          required
          className="flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Add
        </button>
      </form>
    </section>
  );
}
