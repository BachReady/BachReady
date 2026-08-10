import { createClient } from "@/lib/supabase/server";
import {
  createPackage,
  updatePackage,
  deletePackage,
  createCatalogueItem,
  updateCatalogueItem,
  deleteCatalogueItem,
  importPackagesCsv,
  importCatalogueItemsCsv,
} from "./actions";

type SearchParams = Promise<{ error?: string }>;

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
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
  category: string;
  is_local_nz: boolean;
  origin_story: string | null;
};

function toDollars(cents: number) {
  return (cents / 100).toFixed(2);
}

export default async function CataloguePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();

  const [{ data: packages }, { data: items }] = await Promise.all([
    supabase.from("packages").select("*").order("name"),
    // Explicit column list, not "*" — catalogue_items.cost_price_cents is
    // revoked from anon/authenticated entirely (migration 0009), and
    // requesting it via "*" throws a permission error rather than
    // silently omitting it, which would empty this whole page.
    supabase
      .from("catalogue_items")
      .select("id, sku, name, unit, price_cents, category, is_local_nz, origin_story")
      .order("category, name"),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Catalogue</h1>
        <p className="text-sm text-neutral-500">
          Manage the curated packages and grocery items guests can order.
          Alcohol isn&apos;t supported yet, so there&apos;s no option to add
          it here.
        </p>
      </div>

      {error && (
        <pre className="whitespace-pre-wrap rounded bg-red-50 p-3 text-sm text-red-700">
          {error}
        </pre>
      )}

      <PackagesSection packages={(packages ?? []) as Package[]} />
      <CatalogueItemsSection items={(items ?? []) as CatalogueItem[]} />
    </div>
  );
}

function PackagesSection({ packages }: { packages: Package[] }) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">Packages</h2>
        <a
          href="/catalogue/export/packages"
          className="text-xs font-medium text-neutral-700 hover:underline"
        >
          Export CSV
        </a>
      </div>

      <form
        action={importPackagesCsv}
        className="mb-4 flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50 p-3"
      >
        <input
          type="file"
          name="csv"
          accept=".csv,text/csv"
          required
          className="text-xs"
        />
        <button
          type="submit"
          className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
        >
          Import CSV
        </button>
        <span className="text-xs text-neutral-400">
          All rows must be valid or nothing is applied.
        </span>
      </form>

      <ul className="mb-6 flex flex-col gap-4">
        {packages.map((p) => (
          <li
            key={p.id}
            className="rounded border border-neutral-100 bg-neutral-50 p-3"
          >
            <form
              action={updatePackage.bind(null, p.id)}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  name="name"
                  defaultValue={p.name}
                  required
                  placeholder="Name"
                  className="rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="tagline"
                  defaultValue={p.tagline ?? ""}
                  placeholder="Tagline"
                  className="flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="price_dollars"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={toDollars(p.price_cents)}
                  required
                  className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
              </div>
              <input
                name="item_labels"
                defaultValue={p.item_labels.join(", ")}
                placeholder="Item labels, comma separated"
                className="rounded border border-neutral-300 px-2 py-1 text-sm"
              />
              <textarea
                name="origin_story"
                defaultValue={p.origin_story ?? ""}
                placeholder="Origin story (optional)"
                rows={2}
                className="rounded border border-neutral-300 px-2 py-1 text-sm"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="is_local_nz"
                  defaultChecked={p.is_local_nz}
                />
                NZ made / local
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
                >
                  Save
                </button>
                <button
                  type="submit"
                  formAction={deletePackage.bind(null, p.id)}
                  className="rounded px-3 py-1 text-xs text-neutral-400 hover:text-red-600"
                >
                  Delete
                </button>
              </div>
            </form>
          </li>
        ))}
        {packages.length === 0 && (
          <p className="text-sm text-neutral-500">No packages yet.</p>
        )}
      </ul>

      <form
        action={createPackage}
        className="flex flex-col gap-2 border-t border-neutral-200 pt-4"
      >
        <p className="text-xs font-medium text-neutral-500">Add package</p>
        <div className="flex flex-wrap gap-2">
          <input
            name="name"
            required
            placeholder="Name"
            className="rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="tagline"
            placeholder="Tagline"
            className="flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="price_dollars"
            type="number"
            step="0.01"
            min="0"
            required
            placeholder="Price ($)"
            className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
        </div>
        <input
          name="item_labels"
          placeholder="Item labels, comma separated"
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <textarea
          name="origin_story"
          placeholder="Origin story (optional)"
          rows={2}
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_local_nz" />
          NZ made / local
        </label>
        <button
          type="submit"
          className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Add package
        </button>
      </form>
    </section>
  );
}

function CatalogueItemsSection({ items }: { items: CatalogueItem[] }) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">
          Catalogue items
        </h2>
        <a
          href="/catalogue/export/catalogue-items"
          className="text-xs font-medium text-neutral-700 hover:underline"
        >
          Export CSV
        </a>
      </div>

      <form
        action={importCatalogueItemsCsv}
        className="mb-4 flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50 p-3"
      >
        <input
          type="file"
          name="csv"
          accept=".csv,text/csv"
          required
          className="text-xs"
        />
        <button
          type="submit"
          className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
        >
          Import CSV
        </button>
        <span className="text-xs text-neutral-400">
          All rows must be valid or nothing is applied.
        </span>
      </form>

      <ul className="mb-6 flex flex-col gap-4">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded border border-neutral-100 bg-neutral-50 p-3"
          >
            <form
              action={updateCatalogueItem.bind(null, item.id)}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  name="sku"
                  defaultValue={item.sku}
                  required
                  placeholder="SKU"
                  className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="name"
                  defaultValue={item.name}
                  required
                  placeholder="Name"
                  className="flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="unit"
                  defaultValue={item.unit}
                  required
                  placeholder="Unit"
                  className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="category"
                  defaultValue={item.category}
                  required
                  placeholder="Category"
                  className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
                <input
                  name="price_dollars"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={toDollars(item.price_cents)}
                  required
                  className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                />
              </div>
              <textarea
                name="origin_story"
                defaultValue={item.origin_story ?? ""}
                placeholder="Origin story (optional)"
                rows={2}
                className="rounded border border-neutral-300 px-2 py-1 text-sm"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="is_local_nz"
                  defaultChecked={item.is_local_nz}
                />
                NZ made / local
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
                >
                  Save
                </button>
                <button
                  type="submit"
                  formAction={deleteCatalogueItem.bind(null, item.id)}
                  className="rounded px-3 py-1 text-xs text-neutral-400 hover:text-red-600"
                >
                  Delete
                </button>
              </div>
            </form>
          </li>
        ))}
        {items.length === 0 && (
          <p className="text-sm text-neutral-500">No catalogue items yet.</p>
        )}
      </ul>

      <form
        action={createCatalogueItem}
        className="flex flex-col gap-2 border-t border-neutral-200 pt-4"
      >
        <p className="text-xs font-medium text-neutral-500">
          Add catalogue item
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            name="sku"
            required
            placeholder="SKU"
            className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="name"
            required
            placeholder="Name"
            className="flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="unit"
            required
            placeholder="Unit (e.g. 2L, 500g)"
            className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="category"
            required
            placeholder="Category"
            className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="price_dollars"
            type="number"
            step="0.01"
            min="0"
            required
            placeholder="Price ($)"
            className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
        </div>
        <textarea
          name="origin_story"
          placeholder="Origin story (optional)"
          rows={2}
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_local_nz" />
          NZ made / local
        </label>
        <button
          type="submit"
          className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Add item
        </button>
      </form>
    </section>
  );
}
