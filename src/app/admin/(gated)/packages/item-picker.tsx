"use client";

import { useMemo, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { addPackageItem } from "./actions";

type CatalogueItemOption = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
};

const MAX_RESULTS = 20;

// 364 real catalogue items today — small enough to filter entirely in
// the browser, no search endpoint needed. "Straightforward, not a
// data-entry chore" was the ask; a giant <select> of 364 options isn't
// that, so this is a type-to-filter list instead.
export function PackageItemPicker({
  packageId,
  items,
  alreadyAddedIds,
}: {
  packageId: string;
  items: CatalogueItemOption[];
  alreadyAddedIds: Set<string>;
}) {
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const available = items.filter((i) => !alreadyAddedIds.has(i.id));
    if (!q) return available.slice(0, MAX_RESULTS);
    return available
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q),
      )
      .slice(0, MAX_RESULTS);
  }, [query, items, alreadyAddedIds]);

  return (
    <div className="rounded border border-dashed border-neutral-300 p-3">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search catalogue items by name or SKU to add…"
        className="mb-2 w-full rounded border border-neutral-300 px-2 py-1 text-sm"
      />
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {results.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 rounded px-1 py-1 text-sm hover:bg-neutral-50"
          >
            <span className="truncate">
              {item.name}{" "}
              <span className="text-xs text-neutral-400">
                {item.sku} · ${(item.price_cents / 100).toFixed(2)} / {item.unit}
              </span>
            </span>
            <form
              action={addPackageItem.bind(null, packageId)}
              className="flex shrink-0 items-center gap-1"
            >
              <input type="hidden" name="catalogue_item_id" value={item.id} />
              <input
                name="quantity"
                type="number"
                step="1"
                min="1"
                defaultValue={1}
                className="w-14 rounded border border-neutral-300 px-1 py-0.5 text-xs"
              />
              <SubmitButton className="rounded bg-neutral-900 px-2 py-0.5 text-xs font-medium text-white">
                Add
              </SubmitButton>
            </form>
          </li>
        ))}
        {results.length === 0 && (
          <li className="px-1 py-1 text-xs text-neutral-400">
            {query.trim() ? "No matching items." : "No items left to add."}
          </li>
        )}
      </ul>
      {items.length - alreadyAddedIds.size > MAX_RESULTS && !query.trim() && (
        <p className="mt-1 text-xs text-neutral-400">
          Showing first {MAX_RESULTS} — search to narrow.
        </p>
      )}
    </div>
  );
}
