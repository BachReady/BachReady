import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createProperty, deleteProperty } from "./actions";

type SearchParams = Promise<{ error?: string }>;

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();

  const { data: properties } = await supabase
    .from("properties")
    .select("id, name, suburb, region")
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Properties</h1>
        <p className="text-sm text-neutral-500">
          Add and manage the properties in your portfolio.
        </p>
      </div>

      {error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      <form
        action={createProperty}
        className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 bg-white p-4"
      >
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input
            name="name"
            required
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Suburb
          <input
            name="suburb"
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Region
          <input
            name="region"
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Add property
        </button>
      </form>

      <ul className="flex flex-col gap-2">
        {(properties ?? []).map((property) => (
          <li
            key={property.id}
            className="flex items-center justify-between rounded border border-neutral-200 bg-white p-4"
          >
            <Link
              href={`/properties/${property.id}`}
              className="flex flex-col"
            >
              <span className="font-medium">{property.name}</span>
              <span className="text-sm text-neutral-500">
                {[property.suburb, property.region]
                  .filter(Boolean)
                  .join(", ") || "No location set"}
              </span>
            </Link>
            <form action={deleteProperty.bind(null, property.id)}>
              <button
                type="submit"
                className="text-sm text-neutral-400 hover:text-red-600"
              >
                Delete
              </button>
            </form>
          </li>
        ))}
        {(properties ?? []).length === 0 && (
          <p className="text-sm text-neutral-500">
            No properties yet — add your first one above.
          </p>
        )}
      </ul>
    </div>
  );
}
