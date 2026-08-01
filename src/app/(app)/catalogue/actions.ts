"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function toCents(value: FormDataEntryValue | null): number {
  const n = Math.round(parseFloat(String(value ?? "0")) * 100);
  return Number.isFinite(n) ? n : 0;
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
