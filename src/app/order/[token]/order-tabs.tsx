"use client";

import { useState } from "react";
import { useCart } from "./cart-context";

type Package = {
  id: string;
  name: string;
  tagline: string | null;
  price_cents: number;
  item_labels: string[];
  is_local_nz: boolean;
  origin_story: string | null;
};

type CatalogueItem = {
  id: string;
  name: string;
  unit: string;
  price_cents: number;
  category: string;
  is_local_nz: boolean;
  origin_story: string | null;
  contains_alcohol: boolean;
};

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

// Host Responsibility Policy, Appendix A — exact wording, not to be
// paraphrased without updating the policy document first.
function AlcoholDeclarationModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded bg-white p-5">
        <p className="text-sm">
          This item contains alcohol. By adding it to your order, you
          confirm you are 18 years of age or over.
        </p>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5"
          />
          I confirm I am 18 years of age or over.
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded px-3 py-1.5 text-sm text-neutral-500"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!checked}
            className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-300"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

export function OrderTabs({
  packages,
  items,
}: {
  packages: Package[];
  items: CatalogueItem[];
}) {
  const [tab, setTab] = useState<"packages" | "aisles">("packages");
  const [search, setSearch] = useState("");
  const [pendingAlcoholItem, setPendingAlcoholItem] =
    useState<CatalogueItem | null>(null);
  const { add, alcoholAgeDeclaredAt, declareAlcoholAge } = useCart();

  function addCatalogueItem(item: CatalogueItem) {
    if (item.contains_alcohol && !alcoholAgeDeclaredAt) {
      setPendingAlcoholItem(item);
      return;
    }
    add({
      type: "catalogue_item",
      id: item.id,
      name: item.name,
      unitPriceCents: item.price_cents,
      containsAlcohol: item.contains_alcohol,
    });
  }

  const filteredItems = items.filter(
    (i) =>
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      i.category.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="mb-4 flex gap-4 border-b border-neutral-200">
        <button
          onClick={() => setTab("packages")}
          className={`pb-2 text-sm font-medium ${
            tab === "packages"
              ? "border-b-2 border-neutral-900 text-neutral-900"
              : "text-neutral-400"
          }`}
        >
          Packages
        </button>
        <button
          onClick={() => setTab("aisles")}
          className={`pb-2 text-sm font-medium ${
            tab === "aisles"
              ? "border-b-2 border-neutral-900 text-neutral-900"
              : "text-neutral-400"
          }`}
        >
          Shop the aisles
        </button>
      </div>

      {tab === "packages" && (
        <ul className="flex flex-col gap-3">
          {packages.map((p) => (
            <li
              key={p.id}
              className="rounded border border-neutral-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{p.name}</p>
                  {p.tagline && (
                    <p className="text-sm text-neutral-500">{p.tagline}</p>
                  )}
                </div>
                <span className="whitespace-nowrap font-medium">
                  {formatPrice(p.price_cents)}
                </span>
              </div>
              {p.item_labels.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.item_labels.map((label) => (
                    <span
                      key={label}
                      className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {p.is_local_nz && (
                <p className="mt-2 text-xs font-medium text-green-700">
                  NZ made / local
                </p>
              )}
              {p.origin_story && (
                <p className="mt-1 text-xs text-neutral-500">
                  {p.origin_story}
                </p>
              )}
              <button
                onClick={() =>
                  add({
                    type: "package",
                    id: p.id,
                    name: p.name,
                    unitPriceCents: p.price_cents,
                  })
                }
                className="mt-3 rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
              >
                Add to cart
              </button>
            </li>
          ))}
          {packages.length === 0 && (
            <p className="text-sm text-neutral-500">
              No packages available.
            </p>
          )}
        </ul>
      )}

      {tab === "aisles" && (
        <div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search the aisles"
            className="mb-3 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
          />
          <ul className="flex flex-col gap-2">
            {filteredItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded border border-neutral-200 bg-white p-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {item.name}{" "}
                    <span className="text-neutral-400">({item.unit})</span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    {item.category}
                    {item.is_local_nz ? " · NZ made / local" : ""}
                  </p>
                  {item.origin_story && (
                    <p className="text-xs text-neutral-400">
                      {item.origin_story}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-sm font-medium">
                    {formatPrice(item.price_cents)}
                  </span>
                  <button
                    onClick={() => addCatalogueItem(item)}
                    className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              </li>
            ))}
            {filteredItems.length === 0 && (
              <p className="text-sm text-neutral-500">
                No items match your search.
              </p>
            )}
          </ul>
        </div>
      )}

      {pendingAlcoholItem && (
        <AlcoholDeclarationModal
          onCancel={() => setPendingAlcoholItem(null)}
          onConfirm={() => {
            declareAlcoholAge();
            add({
              type: "catalogue_item",
              id: pendingAlcoholItem.id,
              name: pendingAlcoholItem.name,
              unitPriceCents: pendingAlcoholItem.price_cents,
              containsAlcohol: true,
            });
            setPendingAlcoholItem(null);
          }}
        />
      )}
    </div>
  );
}
