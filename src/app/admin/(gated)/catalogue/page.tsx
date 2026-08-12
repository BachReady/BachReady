import { createAdminClient } from "@/lib/supabase/admin";
import { SubmitButton } from "@/components/submit-button";
import {
  updateCatalogueItemCostAndStock,
  updateHostConsumableStock,
  importCatalogueItemsCsv,
  importHostConsumablesCsv,
  importProducersCsv,
} from "./actions";

type SearchParams = Promise<{ error?: string }>;

type CatalogueItemRow = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
  cost_price_cents: number | null;
  category: string;
  stocked: boolean;
  quantity_on_hand: number;
  low_stock_threshold: number | null;
};

type HostConsumableRow = {
  id: string;
  name: string;
  unit: string;
  category: string | null;
  stocked: boolean;
  quantity_on_hand: number;
  low_stock_threshold: number | null;
};

type ProducerRow = {
  id: string;
  name: string;
  place: string;
  verified_at: string | null;
};

function toDollars(cents: number | null) {
  return cents === null ? "" : (cents / 100).toFixed(2);
}

function StockBadges({
  stocked,
  quantityOnHand,
  lowStockThreshold,
}: {
  stocked: boolean;
  quantityOnHand: number;
  lowStockThreshold: number | null;
}) {
  if (!stocked) return null;

  const isNegative = quantityOnHand < 0;
  const isLow =
    !isNegative &&
    lowStockThreshold !== null &&
    quantityOnHand <= lowStockThreshold;

  return (
    <>
      {isNegative && (
        <span className="w-fit rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
          Stock anomaly — count is negative, check for an unlogged
          delivery or miscount
        </span>
      )}
      {isLow && (
        <span className="w-fit rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
          Low stock
        </span>
      )}
    </>
  );
}

export default async function AdminCataloguePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;
  const admin = createAdminClient();

  const [{ data: items }, { data: consumables }, { data: producers }] =
    await Promise.all([
      admin
        .from("catalogue_items")
        .select(
          "id, sku, name, unit, price_cents, cost_price_cents, category, stocked, quantity_on_hand, low_stock_threshold",
        )
        .order("category, name"),
      admin
        .from("host_consumables")
        .select("id, name, unit, category, stocked, quantity_on_hand, low_stock_threshold")
        .order("category, name"),
      admin
        .from("producers")
        .select("id, name, place, verified_at")
        .order("name"),
    ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Catalogue: cost &amp; stock</h1>
        <p className="text-sm text-neutral-500">
          Cost and depot stock are admin-only — never visible to guests or
          on the PM catalogue screen. Everything else about a catalogue
          item (name, price, description) is still managed there.
        </p>
      </div>

      {error && (
        <pre className="whitespace-pre-wrap rounded bg-red-50 p-3 text-sm text-red-700">
          {error}
        </pre>
      )}

      <ProducersSection producers={(producers ?? []) as ProducerRow[]} />
      <CatalogueItemsSection items={(items ?? []) as CatalogueItemRow[]} />
      <HostConsumablesSection
        consumables={(consumables ?? []) as HostConsumableRow[]}
      />
    </div>
  );
}

function ProducersSection({ producers }: { producers: ProducerRow[] }) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">Producers</h2>
        <div className="flex items-center gap-3 text-xs">
          <a
            href="/admin/catalogue/export/producers"
            className="font-medium text-neutral-700 hover:underline"
          >
            Export CSV
          </a>
        </div>
      </div>

      <form
        action={importProducersCsv}
        className="mb-4 flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50 p-3"
      >
        <input
          type="file"
          name="csv"
          accept=".csv,text/csv"
          required
          className="text-xs"
        />
        <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
          Import CSV
        </SubmitButton>
        <span className="text-xs text-neutral-400">
          Import this before catalogue items — catalogue_items.csv&apos;s
          producer_name column has to match a name already in this table,
          or that row is rejected, not silently skipped.
        </span>
      </form>

      <ul className="flex flex-col gap-2">
        {producers.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center gap-3 rounded border border-neutral-100 bg-neutral-50 p-3 text-sm"
          >
            <span className="font-medium">{p.name}</span>
            <span className="text-xs text-neutral-400">{p.place}</span>
            {!p.verified_at && (
              <span className="w-fit rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                Not yet verified
              </span>
            )}
          </li>
        ))}
        {producers.length === 0 && (
          <p className="text-sm text-neutral-500">No producers yet.</p>
        )}
      </ul>
    </section>
  );
}

function CatalogueItemsSection({ items }: { items: CatalogueItemRow[] }) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">
          Catalogue items
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <a
            href="/admin/catalogue/export/catalogue-items"
            className="font-medium text-neutral-700 hover:underline"
          >
            Export CSV
          </a>
        </div>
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
        <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
          Import CSV
        </SubmitButton>
        <span className="text-xs text-neutral-400">
          All rows must be valid or nothing is applied.
        </span>
      </form>

      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded border border-neutral-100 bg-neutral-50 p-3"
          >
            <form
              action={updateCatalogueItemCostAndStock.bind(null, item.id)}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium">{item.name}</span>
                <span className="text-xs text-neutral-400">
                  {item.sku} &middot; {item.category} &middot; sells for $
                  {toDollars(item.price_cents)}
                </span>
                <StockBadges
                  stocked={item.stocked}
                  quantityOnHand={item.quantity_on_hand}
                  lowStockThreshold={item.low_stock_threshold}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-xs text-neutral-500">
                  Cost ($)
                  <input
                    name="cost_dollars"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={toDollars(item.cost_price_cents)}
                    placeholder="Not set"
                    className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-500">
                  <input
                    type="checkbox"
                    name="stocked"
                    defaultChecked={item.stocked}
                  />
                  Stocked (buy in bulk)
                </label>
                <label className="flex flex-col gap-1 text-xs text-neutral-500">
                  Qty on hand
                  <input
                    name="quantity_on_hand"
                    type="number"
                    step="1"
                    defaultValue={item.quantity_on_hand}
                    className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-neutral-500">
                  Low stock at
                  <input
                    name="low_stock_threshold"
                    type="number"
                    step="1"
                    min="0"
                    defaultValue={item.low_stock_threshold ?? ""}
                    placeholder="None"
                    className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                </label>
                <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
                  Save
                </SubmitButton>
              </div>
            </form>
          </li>
        ))}
        {items.length === 0 && (
          <p className="text-sm text-neutral-500">No catalogue items yet.</p>
        )}
      </ul>
    </section>
  );
}

function HostConsumablesSection({
  consumables,
}: {
  consumables: HostConsumableRow[];
}) {
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">
          Host consumables
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <a
            href="/admin/catalogue/export/host-consumables"
            className="font-medium text-neutral-700 hover:underline"
          >
            Export CSV
          </a>
        </div>
      </div>

      <form
        action={importHostConsumablesCsv}
        className="mb-4 flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50 p-3"
      >
        <input
          type="file"
          name="csv"
          accept=".csv,text/csv"
          required
          className="text-xs"
        />
        <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
          Import CSV
        </SubmitButton>
        <span className="text-xs text-neutral-400">
          All rows must be valid or nothing is applied.
        </span>
      </form>

      <p className="mb-3 text-xs text-neutral-500">
        Stock here is adjusted manually when the depot is restocked — it
        isn&apos;t tied to vendor flags automatically, since a flag is a
        note, not a quantity.
      </p>

      <ul className="flex flex-col gap-3">
        {consumables.map((c) => (
          <li
            key={c.id}
            className="rounded border border-neutral-100 bg-neutral-50 p-3"
          >
            <form
              action={updateHostConsumableStock.bind(null, c.id)}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium">{c.name}</span>
                <span className="text-xs text-neutral-400">
                  {c.unit}
                  {c.category ? ` · ${c.category}` : ""}
                </span>
                <StockBadges
                  stocked={c.stocked}
                  quantityOnHand={c.quantity_on_hand}
                  lowStockThreshold={c.low_stock_threshold}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex items-center gap-2 text-xs text-neutral-500">
                  <input
                    type="checkbox"
                    name="stocked"
                    defaultChecked={c.stocked}
                  />
                  Stocked (buy in bulk)
                </label>
                <label className="flex flex-col gap-1 text-xs text-neutral-500">
                  Qty on hand
                  <input
                    name="quantity_on_hand"
                    type="number"
                    step="1"
                    defaultValue={c.quantity_on_hand}
                    className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-neutral-500">
                  Low stock at
                  <input
                    name="low_stock_threshold"
                    type="number"
                    step="1"
                    min="0"
                    defaultValue={c.low_stock_threshold ?? ""}
                    placeholder="None"
                    className="w-24 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                </label>
                <SubmitButton className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
                  Save
                </SubmitButton>
              </div>
            </form>
          </li>
        ))}
        {consumables.length === 0 && (
          <p className="text-sm text-neutral-500">No host consumables yet.</p>
        )}
      </ul>
    </section>
  );
}
