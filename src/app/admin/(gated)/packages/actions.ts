"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/require-admin";
import { parseDollarsToCents } from "@/lib/csv";

// Every read/write on this screen goes through the service-role client —
// packages are admin-only now (migration 0029 dropped the PM write
// policy), and requireAdmin() re-checks the caller server-side the same
// way the cost/stock screen does, since a server action can be invoked
// directly and isn't covered by the layout's own role redirect.

function fail(message: string): never {
  redirect(`/admin/packages?error=${encodeURIComponent(message)}`);
}

// === package shell ===

export async function createPackage(formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const name = (formData.get("name") as string)?.trim();
  if (!name) fail("Package name is required.");

  const priceCents = parseDollarsToCents((formData.get("price_dollars") as string) ?? "");
  if (priceCents === null) fail("Price must be a non-negative number.");

  const admin = createAdminClient();
  // Always created as a draft (published defaults to false) — publishing
  // is a separate, explicit action once real contents exist, never
  // something that can happen accidentally at creation time.
  const { error } = await admin.from("packages").insert({
    name,
    tagline: (formData.get("tagline") as string)?.trim() || null,
    price_cents: priceCents,
    curator_note: (formData.get("curator_note") as string)?.trim() || null,
    is_local_nz: formData.get("is_local_nz") === "on",
    origin_story: (formData.get("origin_story") as string)?.trim() || null,
  });

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function updatePackageDetails(id: string, formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const name = (formData.get("name") as string)?.trim();
  if (!name) fail("Package name is required.");

  const priceCents = parseDollarsToCents((formData.get("price_dollars") as string) ?? "");
  if (priceCents === null) fail("Price must be a non-negative number.");

  const admin = createAdminClient();
  const { error } = await admin
    .from("packages")
    .update({
      name,
      tagline: (formData.get("tagline") as string)?.trim() || null,
      price_cents: priceCents,
      curator_note: (formData.get("curator_note") as string)?.trim() || null,
      is_local_nz: formData.get("is_local_nz") === "on",
      origin_story: (formData.get("origin_story") as string)?.trim() || null,
    })
    .eq("id", id);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function publishPackage(id: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { error } = await admin.from("packages").update({ published: true }).eq("id", id);

  // The publish-guard trigger (migration 0029) raises a real Postgres
  // exception for a package with zero package_items — surface its
  // message as-is rather than a generic failure, so "why won't this
  // publish" has an obvious answer in the UI.
  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function unpublishPackage(id: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { error } = await admin.from("packages").update({ published: false }).eq("id", id);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function retirePackage(id: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { error } = await admin.from("packages").update({ retired: true }).eq("id", id);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function unretirePackage(id: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { error } = await admin.from("packages").update({ retired: false }).eq("id", id);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

// Hard delete is only safe for a package with zero order history — see
// migration 0023's own reasoning (order_lines.package_id is `on delete
// set null`, but order_lines' package_id/catalogue_item_id XOR check
// constraint means a package-type line with both columns nulled out
// violates it outright). Checked here, not relied on as a UI-only
// restriction, since a server action can be called directly.
export async function deletePackageHard(id: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  const { count } = await admin
    .from("order_lines")
    .select("id", { count: "exact", head: true })
    .eq("package_id", id);

  if (count && count > 0) {
    fail(
      `This package has ${count} real order line(s) against it — deleting would violate order_lines' own constraints (the same hazard migration 0023 hit). Retire it instead; retiring keeps history intact and hides it from guests.`,
    );
  }

  const { error } = await admin.from("packages").delete().eq("id", id);
  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

// === package contents (package_items) ===

export async function addPackageItem(packageId: string, formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const catalogueItemId = formData.get("catalogue_item_id") as string;
  const quantity = parseInt((formData.get("quantity") as string) || "", 10);

  if (!catalogueItemId) fail("Choose a catalogue item first.");
  if (!Number.isInteger(quantity) || quantity < 1) {
    fail("Quantity must be a whole number of at least 1.");
  }

  const admin = createAdminClient();
  const { error } = await admin.from("package_items").insert({
    package_id: packageId,
    catalogue_item_id: catalogueItemId,
    quantity,
  });

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function updatePackageItemQuantity(itemId: string, formData: FormData) {
  if (!(await requireAdmin())) redirect("/login");

  const quantity = parseInt((formData.get("quantity") as string) || "", 10);
  if (!Number.isInteger(quantity) || quantity < 1) {
    fail("Quantity must be a whole number of at least 1.");
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("package_items")
    .update({ quantity })
    .eq("id", itemId);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}

export async function removePackageItem(itemId: string) {
  if (!(await requireAdmin())) redirect("/login");

  const admin = createAdminClient();
  // The auto-revert trigger (migration 0029) drops the parent package
  // back to draft here if this was its last item — nothing to do on
  // this side beyond the delete itself.
  const { error } = await admin.from("package_items").delete().eq("id", itemId);

  if (error) fail(error.message);
  revalidatePath("/admin/packages");
}
