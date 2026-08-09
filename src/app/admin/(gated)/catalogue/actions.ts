"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/require-admin";
import {
  formatRowErrors,
  parseBoolean,
  parseCentsInt,
  parseCsvText,
  parseDollarsToCents,
  parseOptionalInt,
  toCsvText,
  type RowError,
} from "@/lib/csv";

// Every read/write on this screen goes through the service-role client,
// not the admin's own session — cost_price_cents/unit_cost_price_cents
// are revoked from the `authenticated` Postgres role entirely (migration
// 0009), so a session-scoped client couldn't read or write them even for
// a real admin. Using the service-role client uniformly for this whole
// screen keeps it one code path instead of splitting cost fields onto a
// separate client from everything else here.

function toDollars(cents: number | null): string {
  return cents === null ? "" : (cents / 100).toFixed(2);
}

export async function updateCatalogueItemCostAndStock(
  itemId: string,
  formData: FormData,
) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();

  const costRaw = (formData.get("cost_dollars") as string) ?? "";
  const cost = costRaw.trim() ? parseDollarsToCents(costRaw) : null;
  const thresholdRaw = (formData.get("low_stock_threshold") as string) ?? "";
  const threshold = parseOptionalInt(thresholdRaw);

  if (costRaw.trim() && cost === null) {
    redirect(
      `/admin/catalogue?error=${encodeURIComponent("Cost must be a non-negative number.")}`,
    );
  }
  if (threshold !== null && Number.isNaN(threshold)) {
    redirect(
      `/admin/catalogue?error=${encodeURIComponent("Low stock threshold must be a whole number.")}`,
    );
  }

  const { error } = await admin
    .from("catalogue_items")
    .update({
      cost_price_cents: cost,
      stocked: formData.get("stocked") === "on",
      quantity_on_hand: parseInt(
        (formData.get("quantity_on_hand") as string) || "0",
        10,
      ),
      low_stock_threshold: threshold,
    })
    .eq("id", itemId);

  if (error) {
    redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/admin/catalogue");
}

export async function updateHostConsumableStock(
  consumableId: string,
  formData: FormData,
) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();

  const thresholdRaw = (formData.get("low_stock_threshold") as string) ?? "";
  const threshold = parseOptionalInt(thresholdRaw);

  if (threshold !== null && Number.isNaN(threshold)) {
    redirect(
      `/admin/catalogue?error=${encodeURIComponent("Low stock threshold must be a whole number.")}`,
    );
  }

  const { error } = await admin
    .from("host_consumables")
    .update({
      stocked: formData.get("stocked") === "on",
      quantity_on_hand: parseInt(
        (formData.get("quantity_on_hand") as string) || "0",
        10,
      ),
      low_stock_threshold: threshold,
    })
    .eq("id", consumableId);

  if (error) {
    redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/admin/catalogue");
}

// === CSV export ===

export async function exportCatalogueItemsCsv() {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { data } = await admin
    .from("catalogue_items")
    .select(
      "id, sku, name, unit, price_cents, cost_price_cents, category, band, sourcing, contains_alcohol, is_local_nz, origin_story, season_start_month, season_end_month, stocked, quantity_on_hand, low_stock_threshold",
    )
    .order("category, name");

  const columns = [
    "id",
    "sku",
    "name",
    "unit",
    "price_dollars",
    "cost_dollars",
    "category",
    "band",
    "sourcing",
    "contains_alcohol",
    "is_local_nz",
    "origin_story",
    "season_start_month",
    "season_end_month",
    "stocked",
    "quantity_on_hand",
    "low_stock_threshold",
  ];

  const rows = (data ?? []).map((item) => ({
    id: item.id,
    sku: item.sku,
    name: item.name,
    unit: item.unit,
    price_dollars: toDollars(item.price_cents),
    cost_dollars: toDollars(item.cost_price_cents),
    category: item.category,
    band: item.band ?? "",
    sourcing: item.sourcing ?? "",
    contains_alcohol: item.contains_alcohol,
    is_local_nz: item.is_local_nz,
    origin_story: item.origin_story ?? "",
    season_start_month: item.season_start_month ?? "",
    season_end_month: item.season_end_month ?? "",
    stocked: item.stocked,
    quantity_on_hand: item.quantity_on_hand,
    low_stock_threshold: item.low_stock_threshold ?? "",
  }));

  return toCsvText(rows, columns);
}

export async function exportHostConsumablesCsv() {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { data } = await admin
    .from("host_consumables")
    .select(
      "id, sku, name, item_type, unit, category, tier, sourcing, price_cents, cost_price_cents, is_local_nz, origin_story, stocked, quantity_on_hand, low_stock_threshold",
    )
    .order("category, name");

  const columns = [
    "id",
    "sku",
    "name",
    "item_type",
    "unit",
    "category",
    "tier",
    "sourcing",
    "price_dollars",
    "cost_dollars",
    "is_local_nz",
    "origin_story",
    "stocked",
    "quantity_on_hand",
    "low_stock_threshold",
  ];

  const rows = (data ?? []).map((c) => ({
    id: c.id,
    sku: c.sku ?? "",
    name: c.name,
    item_type: c.item_type ?? "",
    unit: c.unit,
    category: c.category ?? "",
    tier: c.tier ?? "",
    sourcing: c.sourcing ?? "",
    price_dollars: toDollars(c.price_cents),
    cost_dollars: toDollars(c.cost_price_cents),
    is_local_nz: c.is_local_nz,
    origin_story: c.origin_story ?? "",
    stocked: c.stocked,
    quantity_on_hand: c.quantity_on_hand,
    low_stock_threshold: c.low_stock_threshold ?? "",
  }));

  return toCsvText(rows, columns);
}

// === CSV import ===
//
// All-or-nothing: every row is validated first, and the whole file is
// rejected with a full row-by-row error report on any failure. A
// partially-applied bulk edit is a worse failure mode than "fix row 14
// and re-upload" — nothing here should ever half-commit.

type CatalogueItemImportRow = {
  id?: string;
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
  cost_price_cents: number | null;
  category: string;
  contains_alcohol: boolean;
  is_local_nz: boolean;
  origin_story: string | null;
  stocked: boolean;
  quantity_on_hand: number;
  low_stock_threshold: number | null;
  band: string | null;
  sourcing: string | null;
  season_start_month: number | null;
  season_end_month: number | null;
};

export async function importCatalogueItemsCsv(formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const file = formData.get("csv") as File | null;
  if (!file || file.size === 0) {
    redirect(`/admin/catalogue?error=${encodeURIComponent("Choose a CSV file first.")}`);
  }

  const text = await file.text();
  const rawRows = parseCsvText(text);

  const errors: RowError[] = [];
  const parsed: CatalogueItemImportRow[] = [];
  const skusSeen = new Map<string, number>();

  rawRows.forEach((raw, i) => {
    const row = i + 2;
    const sku = (raw.sku ?? "").trim();
    const name = (raw.name ?? "").trim();
    const unit = (raw.unit ?? "").trim();
    const category = (raw.category ?? "").trim();

    if (!sku) errors.push({ row, message: "sku is required." });
    if (!name) errors.push({ row, message: "name is required." });
    if (!unit) errors.push({ row, message: "unit is required." });
    if (!category) errors.push({ row, message: "category is required." });

    if (sku) {
      const firstRow = skusSeen.get(sku);
      if (firstRow) {
        errors.push({
          row,
          message: `sku "${sku}" is a duplicate of row ${firstRow} in this file.`,
        });
      } else {
        skusSeen.set(sku, row);
      }
    }

    // A supplier CSV carries price_cents/cost_cents directly; the admin's
    // own hand-edited export/re-import round trip carries
    // price_dollars/cost_dollars. Prefer the cents column when present so
    // either source works through the same importer.
    const priceCents = raw.price_cents
      ? parseCentsInt(raw.price_cents)
      : parseDollarsToCents(raw.price_dollars ?? "");
    if (priceCents === null) {
      errors.push({
        row,
        message: "price_cents (or price_dollars) must be a non-negative number.",
      });
    }

    let costCents: number | null = null;
    const costRaw = (raw.cost_cents ?? raw.cost_dollars ?? "").trim();
    if (costRaw) {
      costCents = raw.cost_cents
        ? parseCentsInt(raw.cost_cents)
        : parseDollarsToCents(raw.cost_dollars ?? "");
      if (costCents === null) {
        errors.push({
          row,
          message: "cost_cents (or cost_dollars) must be a non-negative number.",
        });
      }
    }

    const quantityRaw = (raw.quantity_on_hand ?? "0").trim();
    const quantity = quantityRaw === "" ? 0 : Number(quantityRaw);
    if (!Number.isInteger(quantity)) {
      errors.push({ row, message: "quantity_on_hand must be a whole number." });
    }

    const threshold = parseOptionalInt(raw.low_stock_threshold ?? "");
    if (threshold !== null && Number.isNaN(threshold)) {
      errors.push({ row, message: "low_stock_threshold must be a whole number." });
    }

    const seasonStart = parseOptionalInt(raw.season_start_month ?? "");
    if (seasonStart !== null && Number.isNaN(seasonStart)) {
      errors.push({ row, message: "season_start_month must be a whole number." });
    }

    const seasonEnd = parseOptionalInt(raw.season_end_month ?? "");
    if (seasonEnd !== null && Number.isNaN(seasonEnd)) {
      errors.push({ row, message: "season_end_month must be a whole number." });
    }

    if (errors.some((e) => e.row === row)) return;

    parsed.push({
      id: raw.id?.trim() || undefined,
      sku,
      name,
      unit,
      price_cents: priceCents!,
      cost_price_cents: costCents,
      category,
      contains_alcohol: parseBoolean(raw.contains_alcohol ?? ""),
      is_local_nz: parseBoolean(raw.is_local_nz ?? ""),
      origin_story: raw.origin_story?.trim() || null,
      stocked: parseBoolean(raw.stocked ?? ""),
      quantity_on_hand: quantity,
      low_stock_threshold: threshold,
      band: raw.band?.trim() || null,
      sourcing: raw.sourcing?.trim() || null,
      season_start_month: seasonStart,
      season_end_month: seasonEnd,
    });
  });

  if (errors.length > 0) {
    redirect(`/admin/catalogue?error=${encodeURIComponent(formatRowErrors(errors))}`);
  }

  const admin = createAdminClient();
  const withId = parsed.filter((r) => r.id);
  // supabase-js's upsert() includes any key present on the object — even
  // an `id: undefined` own-property — in the generated column list,
  // sending it through as an explicit null rather than omitting it.
  // Since every row here has `id` as a declared (if undefined) key, the
  // id column has to be stripped outright, not just left falsy.
  const withoutId = parsed.filter((r) => !r.id).map((r) => {
    const rest = { ...r };
    delete rest.id;
    return rest;
  });

  if (withId.length > 0) {
    const { error } = await admin.from("catalogue_items").upsert(withId, { onConflict: "id" });
    if (error) {
      redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
    }
  }
  if (withoutId.length > 0) {
    const { error } = await admin
      .from("catalogue_items")
      .upsert(
        withoutId,
        { onConflict: "sku" },
      );
    if (error) {
      redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
    }
  }

  revalidatePath("/admin/catalogue");
}

type HostConsumableImportRow = {
  id?: string;
  sku: string;
  name: string;
  item_type: string | null;
  unit: string;
  category: string | null;
  tier: string | null;
  sourcing: string | null;
  price_cents: number;
  cost_price_cents: number | null;
  is_local_nz: boolean;
  origin_story: string | null;
  stocked: boolean;
  quantity_on_hand: number;
  low_stock_threshold: number | null;
};

export async function importHostConsumablesCsv(formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const file = formData.get("csv") as File | null;
  if (!file || file.size === 0) {
    redirect(`/admin/catalogue?error=${encodeURIComponent("Choose a CSV file first.")}`);
  }

  const text = await file.text();
  const rawRows = parseCsvText(text);

  const errors: RowError[] = [];
  const parsed: HostConsumableImportRow[] = [];
  const skusSeen = new Map<string, number>();

  rawRows.forEach((raw, i) => {
    const row = i + 2;
    const sku = (raw.sku ?? "").trim();
    const name = (raw.name ?? "").trim();
    const unit = (raw.unit ?? "").trim();

    if (!sku) errors.push({ row, message: "sku is required." });
    if (!name) errors.push({ row, message: "name is required." });
    if (!unit) errors.push({ row, message: "unit is required." });

    if (sku) {
      const firstRow = skusSeen.get(sku);
      if (firstRow) {
        errors.push({
          row,
          message: `sku "${sku}" is a duplicate of row ${firstRow} in this file.`,
        });
      } else {
        skusSeen.set(sku, row);
      }
    }

    const priceCents = raw.price_cents
      ? parseCentsInt(raw.price_cents)
      : parseDollarsToCents(raw.price_dollars ?? "");
    if (priceCents === null) {
      errors.push({
        row,
        message: "price_cents (or price_dollars) must be a non-negative number.",
      });
    }

    let costCents: number | null = null;
    const costRaw = (raw.cost_cents ?? raw.cost_dollars ?? "").trim();
    if (costRaw) {
      costCents = raw.cost_cents
        ? parseCentsInt(raw.cost_cents)
        : parseDollarsToCents(raw.cost_dollars ?? "");
      if (costCents === null) {
        errors.push({
          row,
          message: "cost_cents (or cost_dollars) must be a non-negative number.",
        });
      }
    }

    const quantityRaw = (raw.quantity_on_hand ?? "0").trim();
    const quantity = quantityRaw === "" ? 0 : Number(quantityRaw);
    if (!Number.isInteger(quantity)) {
      errors.push({ row, message: "quantity_on_hand must be a whole number." });
    }

    const threshold = parseOptionalInt(raw.low_stock_threshold ?? "");
    if (threshold !== null && Number.isNaN(threshold)) {
      errors.push({ row, message: "low_stock_threshold must be a whole number." });
    }

    if (errors.some((e) => e.row === row)) return;

    parsed.push({
      id: raw.id?.trim() || undefined,
      sku,
      name,
      item_type: raw.item_type?.trim() || null,
      unit,
      category: raw.category?.trim() || null,
      tier: raw.tier?.trim() || null,
      sourcing: raw.sourcing?.trim() || null,
      price_cents: priceCents!,
      cost_price_cents: costCents,
      is_local_nz: parseBoolean(raw.is_local_nz ?? ""),
      origin_story: raw.origin_story?.trim() || null,
      stocked: parseBoolean(raw.stocked ?? ""),
      quantity_on_hand: quantity,
      low_stock_threshold: threshold,
    });
  });

  if (errors.length > 0) {
    redirect(`/admin/catalogue?error=${encodeURIComponent(formatRowErrors(errors))}`);
  }

  const admin = createAdminClient();
  const withId = parsed.filter((r) => r.id);
  // supabase-js's upsert() includes any key present on the object — even
  // an `id: undefined` own-property — in the generated column list,
  // sending it through as an explicit null rather than omitting it.
  // Since every row here has `id` as a declared (if undefined) key, the
  // id column has to be stripped outright, not just left falsy.
  const withoutId = parsed.filter((r) => !r.id).map((r) => {
    const rest = { ...r };
    delete rest.id;
    return rest;
  });

  if (withId.length > 0) {
    const { error } = await admin.from("host_consumables").upsert(withId, { onConflict: "id" });
    if (error) {
      redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
    }
  }
  if (withoutId.length > 0) {
    const { error } = await admin
      .from("host_consumables")
      .upsert(withoutId, { onConflict: "sku" });
    if (error) {
      redirect(`/admin/catalogue?error=${encodeURIComponent(error.message)}`);
    }
  }

  revalidatePath("/admin/catalogue");
}
