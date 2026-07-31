import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Readiness = "ready" | "partial" | "not_started";

type PropertyRow = {
  id: string;
  name: string;
  suburb: string | null;
  region: string | null;
  checklist_templates: { label: string }[];
};

const STATUS_LABEL: Record<Readiness, string> = {
  ready: "Ready",
  partial: "Needs setup",
  not_started: "Not started",
};

const STATUS_STYLE: Record<Readiness, string> = {
  ready: "bg-green-100 text-green-800",
  partial: "bg-amber-100 text-amber-800",
  not_started: "bg-neutral-200 text-neutral-600",
};

type SearchParams = Promise<{ status?: string }>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { status } = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("properties")
    .select("id, name, suburb, region, checklist_templates(label)")
    .order("created_at", { ascending: false });

  const properties = (data ?? []) as unknown as PropertyRow[];

  const rows = properties.map((p) => {
    const labels = p.checklist_templates.map((c) => c.label);
    const hasCleaning = labels.includes("cleaning");
    const hasInspection = labels.includes("inspection");
    const score = (hasCleaning ? 50 : 0) + (hasInspection ? 50 : 0);
    const readiness: Readiness =
      score === 100 ? "ready" : score === 0 ? "not_started" : "partial";
    return { ...p, hasCleaning, hasInspection, score, readiness };
  });

  const filtered = status ? rows.filter((r) => r.readiness === status) : rows;
  const portfolioScore = rows.length
    ? Math.round(rows.reduce((sum, r) => sum + r.score, 0) / rows.length)
    : 0;

  const filters: { key: string; label: string }[] = [
    { key: "all", label: "All" },
    { key: "ready", label: STATUS_LABEL.ready },
    { key: "partial", label: STATUS_LABEL.partial },
    { key: "not_started", label: STATUS_LABEL.not_started },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Portfolio readiness</h1>
        <p className="text-sm text-neutral-500">
          Checklist setup completeness per property. This will switch to live
          visit completion once vendor check-ins are wired up in a later
          milestone.
        </p>
      </div>

      <div className="rounded border border-neutral-200 bg-white p-4">
        <span className="text-3xl font-semibold">{portfolioScore}%</span>
        <span className="ml-2 text-sm text-neutral-500">
          average setup readiness across {rows.length}{" "}
          {rows.length === 1 ? "property" : "properties"}
        </span>
      </div>

      <div className="flex gap-2 text-sm">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/dashboard" : `/dashboard?status=${f.key}`}
            className={`rounded px-3 py-1 ${
              (status ?? "all") === f.key
                ? "bg-neutral-900 text-white"
                : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <ul className="flex flex-col gap-2">
        {filtered.map((p) => (
          <li key={p.id}>
            <Link
              href={`/properties/${p.id}`}
              className="flex items-center justify-between rounded border border-neutral-200 bg-white p-4 hover:border-neutral-400"
            >
              <div>
                <p className="font-medium">{p.name}</p>
                <p className="text-sm text-neutral-500">
                  {[p.suburb, p.region].filter(Boolean).join(", ") ||
                    "No location set"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-neutral-500">{p.score}%</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[p.readiness]}`}
                >
                  {STATUS_LABEL[p.readiness]}
                </span>
              </div>
            </Link>
          </li>
        ))}
        {filtered.length === 0 && rows.length > 0 && (
          <p className="text-sm text-neutral-500">
            No properties match this filter.
          </p>
        )}
        {rows.length === 0 && (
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
