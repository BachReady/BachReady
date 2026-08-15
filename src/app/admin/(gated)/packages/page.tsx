import { createAdminClient } from "@/lib/supabase/admin";
import { SubmitButton } from "@/components/submit-button";
import { PackageItemPicker } from "./item-picker";
import {
  createPackage,
  updatePackageDetails,
  publishPackage,
  unpublishPackage,
  retirePackage,
  unretirePackage,
  deletePackageHard,
  updatePackageItemQuantity,
  removePackageItem,
} from "./actions";

type SearchParams = Promise<{ error?: string }>;

type CatalogueItemOption = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
};

type PackageItemRow = {
  id: string;
  quantity: number;
  catalogue_items: CatalogueItemOption;
};

type PackageRow = {
  id: string;
  name: string;
  tagline: string | null;
  price_cents: number;
  curator_note: string | null;
  published: boolean;
  retired: boolean;
  is_local_nz: boolean;
  origin_story: string | null;
  contents_updated_at: string;
  summary_updated_at: string;
  package_items: PackageItemRow[];
};

function toDollars(cents: number) {
  return (cents / 100).toFixed(2);
}

function computedContentsCents(items: PackageItemRow[]): number {
  return items.reduce((sum, i) => sum + i.quantity * i.catalogue_items.price_cents, 0);
}

export default async function AdminPackagesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;
  const admin = createAdminClient();

  const [{ data: rawPackages }, { data: catalogueItems }, { data: orderLineRows }] =
    await Promise.all([
      admin
        .from("packages")
        .select(
          "id, name, tagline, price_cents, curator_note, published, retired, is_local_nz, origin_story, contents_updated_at, summary_updated_at, package_items(id, quantity, catalogue_items(id, sku, name, unit, price_cents))",
        )
        .order("retired", { ascending: true })
        .order("published", { ascending: false })
        .order("name", { ascending: true }),
      admin
        .from("catalogue_items")
        .select("id, sku, name, unit, price_cents")
        .eq("retired", false)
        .order("category, name"),
      admin.from("order_lines").select("package_id").not("package_id", "is", null),
    ]);

  // package_items(...).catalogue_items is a to-one embed (catalogue_item_id
  // is a plain FK, one item per row) — supabase-js's untyped inference
  // still shapes it as an array, same quirk as the producers embed on the
  // cost/stock screen, so cast through unknown to the real runtime shape.
  const packages = (rawPackages ?? []) as unknown as PackageRow[];
  const items = (catalogueItems ?? []) as CatalogueItemOption[];

  const orderCountByPackage = new Map<string, number>();
  for (const row of orderLineRows ?? []) {
    const pid = row.package_id as string;
    orderCountByPackage.set(pid, (orderCountByPackage.get(pid) ?? 0) + 1);
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Packages</h1>
        <p className="text-sm text-neutral-500">
          Built centrally, admin-only — guests and PM/host gift-buyers see a
          published package as one curated product, never a SKU list. A
          package can&apos;t be published with no items, and it drops back
          to draft automatically if its last item is removed.
        </p>
      </div>

      {error && (
        <pre className="whitespace-pre-wrap rounded bg-red-50 p-3 text-sm text-red-700">
          {error}
        </pre>
      )}

      <ul className="flex flex-col gap-4">
        {packages.map((p) => (
          <PackageCard
            key={p.id}
            pkg={p}
            catalogueItems={items}
            orderCount={orderCountByPackage.get(p.id) ?? 0}
          />
        ))}
        {packages.length === 0 && (
          <p className="text-sm text-neutral-500">No packages yet.</p>
        )}
      </ul>

      <section className="rounded border border-neutral-200 bg-white p-4">
        <form action={createPackage} className="flex flex-col gap-2">
          <p className="text-xs font-medium text-neutral-500">
            Add package (created as a draft — publish once it has items)
          </p>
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
              placeholder="Selling price ($)"
              className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
            />
          </div>
          <textarea
            name="curator_note"
            placeholder="Guest-facing summary — a written sentence or two of what's included, not a SKU list"
            rows={2}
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
          <SubmitButton className="w-fit rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Add package
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}

function PackageCard({
  pkg,
  catalogueItems,
  orderCount,
}: {
  pkg: PackageRow;
  catalogueItems: CatalogueItemOption[];
  orderCount: number;
}) {
  const computedCents = computedContentsCents(pkg.package_items);
  const marginCents = pkg.price_cents - computedCents;
  const isStale =
    pkg.package_items.length > 0 &&
    new Date(pkg.contents_updated_at) > new Date(pkg.summary_updated_at);
  const alreadyAddedIds = new Set(pkg.package_items.map((i) => i.catalogue_items.id));

  return (
    <li className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{pkg.name}</span>
        {pkg.retired && (
          <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-600">
            Retired
          </span>
        )}
        {!pkg.retired && pkg.published && (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
            Published
          </span>
        )}
        {!pkg.retired && !pkg.published && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            Draft
          </span>
        )}
        {isStale && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            Contents changed since summary was last edited
          </span>
        )}
      </div>

      {/* Price comparison — always shown, so drift is visible before it's a surprise. */}
      <p className="mb-3 text-xs text-neutral-500">
        Computed from contents: ${toDollars(computedCents)} · Selling price: $
        {toDollars(pkg.price_cents)} ·{" "}
        <span className={marginCents < 0 ? "font-medium text-red-600" : ""}>
          Margin: {marginCents < 0 ? "-" : ""}${toDollars(Math.abs(marginCents))}
        </span>
      </p>

      <form
        action={updatePackageDetails.bind(null, pkg.id)}
        className="mb-4 flex flex-col gap-2 border-b border-neutral-100 pb-4"
      >
        <div className="flex flex-wrap gap-2">
          <input
            name="name"
            defaultValue={pkg.name}
            required
            placeholder="Name"
            className="rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="tagline"
            defaultValue={pkg.tagline ?? ""}
            placeholder="Tagline"
            className="flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
          <input
            name="price_dollars"
            type="number"
            step="0.01"
            min="0"
            defaultValue={toDollars(pkg.price_cents)}
            required
            className="w-32 rounded border border-neutral-300 px-2 py-1 text-sm"
          />
        </div>
        <textarea
          name="curator_note"
          defaultValue={pkg.curator_note ?? ""}
          placeholder="Guest-facing summary — a written sentence or two, not a SKU list"
          rows={2}
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <textarea
          name="origin_story"
          defaultValue={pkg.origin_story ?? ""}
          placeholder="Origin story (optional)"
          rows={2}
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_local_nz" defaultChecked={pkg.is_local_nz} />
          NZ made / local
        </label>
        <SubmitButton className="w-fit rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
          Save details
        </SubmitButton>
      </form>

      <div className="mb-4">
        <p className="mb-2 text-xs font-medium text-neutral-500">
          Contents ({pkg.package_items.length} item
          {pkg.package_items.length === 1 ? "" : "s"})
        </p>
        <ul className="mb-2 flex flex-col gap-1">
          {pkg.package_items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-2 rounded bg-neutral-50 px-2 py-1 text-sm"
            >
              <span className="flex-1 truncate">
                {item.catalogue_items.name}{" "}
                <span className="text-xs text-neutral-400">
                  {item.catalogue_items.sku} · $
                  {toDollars(item.catalogue_items.price_cents)} / {item.catalogue_items.unit}
                </span>
              </span>
              <form
                action={updatePackageItemQuantity.bind(null, item.id)}
                className="flex items-center gap-1"
              >
                <input
                  name="quantity"
                  type="number"
                  step="1"
                  min="1"
                  defaultValue={item.quantity}
                  className="w-14 rounded border border-neutral-300 px-1 py-0.5 text-xs"
                />
                <SubmitButton className="rounded bg-neutral-900 px-2 py-0.5 text-xs font-medium text-white">
                  Update
                </SubmitButton>
              </form>
              <form action={removePackageItem.bind(null, item.id)}>
                <SubmitButton className="rounded px-2 py-0.5 text-xs text-neutral-400 hover:text-red-600">
                  Remove
                </SubmitButton>
              </form>
            </li>
          ))}
          {pkg.package_items.length === 0 && (
            <li className="text-xs text-neutral-400">
              No items yet — add some below before publishing.
            </li>
          )}
        </ul>
        <PackageItemPicker
          packageId={pkg.id}
          items={catalogueItems}
          alreadyAddedIds={alreadyAddedIds}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
        {!pkg.published ? (
          <form action={publishPackage.bind(null, pkg.id)}>
            <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
              Publish
            </SubmitButton>
          </form>
        ) : (
          <form action={unpublishPackage.bind(null, pkg.id)}>
            <SubmitButton className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700">
              Unpublish (back to draft)
            </SubmitButton>
          </form>
        )}
        {!pkg.retired ? (
          <form action={retirePackage.bind(null, pkg.id)}>
            <SubmitButton className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700">
              Retire
            </SubmitButton>
          </form>
        ) : (
          <form action={unretirePackage.bind(null, pkg.id)}>
            <SubmitButton className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700">
              Un-retire
            </SubmitButton>
          </form>
        )}
        {orderCount === 0 ? (
          <form action={deletePackageHard.bind(null, pkg.id)}>
            <SubmitButton className="rounded px-3 py-1 text-xs text-neutral-400 hover:text-red-600">
              Delete (never ordered)
            </SubmitButton>
          </form>
        ) : (
          <span className="text-xs text-neutral-400">
            Has {orderCount} real order line{orderCount === 1 ? "" : "s"} — retire instead of
            delete
          </span>
        )}
      </div>
    </li>
  );
}
