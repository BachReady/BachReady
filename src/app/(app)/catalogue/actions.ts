"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  formatRowErrors,
  parseBoolean,
  parseCsvText,
  parseDollarsToCents,
  toCsvText,
  type RowError,
} from "@/lib/csv";

function toCents(value: FormDataEntryValue | null): number {
  const n = Math.round(parseFloat(String(value ?? "0")) * 100);
  return Number.isFinite(n) ? n : 0;
}

function toDollarsString(cents: number) {
  return (cents / 100).toFixed(2);
}

function toLabels(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function createPackage(formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  if (!name) {
    redirect(`/catalogue?error=${encodeURIComponent("Package name is required.")}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.from("packages").insert({
    name,
    tagline: (formData.get("tagline") as string)?.trim() || null,
    price_cents: toCents(formData.get("price_dollars")),
    item_labels: toLabels(formData.get("item_labels")),
    is_local_nz: formData.get("is_local_nz") === "on",
    origin_story: (formData.get("origin_story") as string)?.trim() || null,
  });

  if (error) {
    redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}

export async function updatePackage(id: string, formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  if (!name) {
    redirect(`/catalogue?error=${encodeURIComponent("Package name is required.")}`);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("packages")
    .update({
      name,
      tagline: (formData.get("tagline") as string)?.trim() || null,
      price_cents: toCents(formData.get("price_dollars")),
      item_labels: toLabels(formData.get("item_labels")),
      is_local_nz: formData.get("is_local_nz") === "on",
      origin_story: (formData.get("origin_story") as string)?.trim() || null,
    })
    .eq("id", id);

  if (error) {
    redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}

export async function deletePackage(id: string) {
  const supabase = await createClient();
  await supabase.from("packages").delete().eq("id", id);
  revalidatePath("/catalogue");
}

export async function createCatalogueItem(formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  const sku = (formData.get("sku") as string)?.trim();
  const unit = (formData.get("unit") as string)?.trim();
  const category = (formData.get("category") as string)?.trim();

  if (!name || !sku || !unit || !category) {
    redirect(
      `/catalogue?error=${encodeURIComponent("SKU, name, unit, and category are all required.")}`,
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.from("catalogue_items").insert({
    sku,
    name,
    unit,
    category,
    price_cents: toCents(formData.get("price_dollars")),
    is_local_nz: formData.get("is_local_nz") === "on",
    origin_story: (formData.get("origin_story") as string)?.trim() || null,
  });

  if (error) {
    redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}

export async function updateCatalogueItem(id: string, formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  const sku = (formData.get("sku") as string)?.trim();
  const unit = (formData.get("unit") as string)?.trim();
  const category = (formData.get("category") as string)?.trim();

  if (!name || !sku || !unit || !category) {
    redirect(
      `/catalogue?error=${encodeURIComponent("SKU, name, unit, and category are all required.")}`,
    );
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("catalogue_items")
    .update({
      sku,
      name,
      unit,
      category,
      price_cents: toCents(formData.get("price_dollars")),
      is_local_nz: formData.get("is_local_nz") === "on",
      origin_story: (formData.get("origin_story") as string)?.trim() || null,
    })
    .eq("id", id);

  if (error) {
    redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}

export async function deleteCatalogueItem(id: string) {
  const supabase = await createClient();
  await supabase.from("catalogue_items").delete().eq("id", id);
  revalidatePath("/catalogue");
}

// === CSV export/import ===
//
// Deliberately a narrower field set than the admin catalogue screen's
// CSVs — no cost, no stock. Those columns are column-revoked from this
// screen's session client at the database level anyway (migration
// 0009), so a select("*") here couldn't return them even by accident,
// but keeping the export shape explicit makes that boundary obvious
// rather than incidental.

export async function exportPackagesCsv() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("packages")
    .select("id, name, tagline, price_cents, item_labels, is_local_nz, origin_story")
    .order("name");

  const columns = [
    "id",
    "name",
    "tagline",
    "price_dollars",
    "item_labels",
    "is_local_nz",
    "origin_story",
  ];

  const rows = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    tagline: p.tagline ?? "",
    price_dollars: toDollarsString(p.price_cents),
    item_labels: p.item_labels.join(", "),
    is_local_nz: p.is_local_nz,
    origin_story: p.origin_story ?? "",
  }));

  return toCsvText(rows, columns);
}

export async function exportCatalogueItemsCsv() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("catalogue_items")
    .select("id, sku, name, unit, price_cents, category, is_local_nz, origin_story")
    .order("category, name");

  const columns = [
    "id",
    "sku",
    "name",
    "unit",
    "price_dollars",
    "category",
    "is_local_nz",
    "origin_story",
  ];

  const rows = (data ?? []).map((item) => ({
    id: item.id,
    sku: item.sku,
    name: item.name,
    unit: item.unit,
    price_dollars: toDollarsString(item.price_cents),
    category: item.category,
    is_local_nz: item.is_local_nz,
    origin_story: item.origin_story ?? "",
  }));

  return toCsvText(rows, columns);
}

// All-or-nothing, same as the admin catalogue CSVs: every row is
// validated before anything is written, and any invalid row rejects the
// whole file with a full row-by-row report rather than half-applying it.

type PackageImportRow = {
  id?: string;
  name: string;
  tagline: string | null;
  price_cents: number;
  item_labels: string[];
  is_local_nz: boolean;
  origin_story: string | null;
};

export async function importPackagesCsv(formData: FormData) {
  const file = formData.get("csv") as File | null;
  if (!file || file.size === 0) {
    redirect(`/catalogue?error=${encodeURIComponent("Choose a CSV file first.")}`);
  }

  const rawRows = parseCsvText(await file.text());
  const errors: RowError[] = [];
  const parsed: PackageImportRow[] = [];

  rawRows.forEach((raw, i) => {
    const row = i + 2;
    const name = (raw.name ?? "").trim();
    if (!name) errors.push({ row, message: "name is required." });

    const priceCents = parseDollarsToCents(raw.price_dollars ?? "");
    if (priceCents === null) {
      errors.push({ row, message: "price_dollars must be a non-negative number." });
    }

    if (errors.some((e) => e.row === row)) return;

    parsed.push({
      id: raw.id?.trim() || undefined,
      name,
      tagline: raw.tagline?.trim() || null,
      price_cents: priceCents!,
      item_labels: toLabels(raw.item_labels ?? ""),
      is_local_nz: parseBoolean(raw.is_local_nz ?? ""),
      origin_story: raw.origin_story?.trim() || null,
    });
  });

  if (errors.length > 0) {
    redirect(`/catalogue?error=${encodeURIComponent(formatRowErrors(errors))}`);
  }

  const supabase = await createClient();
  const withId = parsed.filter((r) => r.id);
  const withoutId = parsed.filter((r) => !r.id);

  if (withId.length > 0) {
    const { error } = await supabase.from("packages").upsert(withId, { onConflict: "id" });
    if (error) redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }
  if (withoutId.length > 0) {
    const { error } = await supabase
      .from("packages")
      .insert(withoutId);
    if (error) redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}

type CatalogueItemImportRow = {
  id?: string;
  sku: string;
  name: string;
  unit: string;
  price_cents: number;
  category: string;
  is_local_nz: boolean;
  origin_story: string | null;
};

export async function importCatalogueItemsCsv(formData: FormData) {
  const file = formData.get("csv") as File | null;
  if (!file || file.size === 0) {
    redirect(`/catalogue?error=${encodeURIComponent("Choose a CSV file first.")}`);
  }

  const rawRows = parseCsvText(await file.text());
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

    const priceCents = parseDollarsToCents(raw.price_dollars ?? "");
    if (priceCents === null) {
      errors.push({ row, message: "price_dollars must be a non-negative number." });
    }

    if (errors.some((e) => e.row === row)) return;

    parsed.push({
      id: raw.id?.trim() || undefined,
      sku,
      name,
      unit,
      price_cents: priceCents!,
      category,
      is_local_nz: parseBoolean(raw.is_local_nz ?? ""),
      origin_story: raw.origin_story?.trim() || null,
    });
  });

  if (errors.length > 0) {
    redirect(`/catalogue?error=${encodeURIComponent(formatRowErrors(errors))}`);
  }

  const supabase = await createClient();
  const withId = parsed.filter((r) => r.id);
  const withoutId = parsed.filter((r) => !r.id);

  if (withId.length > 0) {
    const { error } = await supabase
      .from("catalogue_items")
      .upsert(withId, { onConflict: "id" });
    if (error) redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }
  if (withoutId.length > 0) {
    const { error } = await supabase
      .from("catalogue_items")
      .upsert(
        withoutId,
        { onConflict: "sku" },
      );
    if (error) redirect(`/catalogue?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/catalogue");
}
