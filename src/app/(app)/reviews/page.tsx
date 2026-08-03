import { createClient } from "@/lib/supabase/server";
import { reviewTask } from "./actions";

type PendingRow = {
  id: string;
  photo_url: string | null;
  checklist_templates: { item_text: string } | null;
  bookings: {
    guest_name: string;
    properties: { name: string } | null;
  } | null;
};

export default async function ReviewsPage() {
  const supabase = await createClient();

  const { data } = await supabase
    .from("task_runs")
    .select(
      "id, photo_url, checklist_templates(item_text), bookings(guest_name, properties(name))",
    )
    .eq("photo_status", "uploaded");

  const pending = (data ?? []) as unknown as PendingRow[];

  const withSignedUrls = await Promise.all(
    pending.map(async (t) => {
      if (!t.photo_url) return { ...t, signedUrl: null };
      const { data: signed } = await supabase.storage
        .from("task-photos")
        .createSignedUrl(t.photo_url, 600);
      return { ...t, signedUrl: signed?.signedUrl ?? null };
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Photo review</h1>
        <p className="text-sm text-neutral-500">
          Approve or reject photos vendors have uploaded. The item is
          already marked done — this is a record of what was uploaded,
          not a gate on completion.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {withSignedUrls.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-4 rounded border border-neutral-200 bg-white p-4"
          >
            {t.signedUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={t.signedUrl}
                alt=""
                className="h-24 w-24 shrink-0 rounded object-cover"
              />
            )}
            <div className="flex-1">
              <p className="text-sm font-medium">
                {t.bookings?.properties?.name} — {t.bookings?.guest_name}
              </p>
              <p className="text-sm text-neutral-500">
                {t.checklist_templates?.item_text}
              </p>
            </div>
            <div className="flex gap-2">
              <form action={reviewTask.bind(null, t.id, "approved")}>
                <button
                  type="submit"
                  className="rounded bg-green-600 px-3 py-1 text-xs font-medium text-white"
                >
                  Approve
                </button>
              </form>
              <form action={reviewTask.bind(null, t.id, "rejected")}>
                <button
                  type="submit"
                  className="rounded bg-red-600 px-3 py-1 text-xs font-medium text-white"
                >
                  Reject
                </button>
              </form>
            </div>
          </li>
        ))}
        {withSignedUrls.length === 0 && (
          <p className="text-sm text-neutral-500">
            No photos waiting for review.
          </p>
        )}
      </ul>
    </div>
  );
}
