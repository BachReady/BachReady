"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function markTaskDone(
  visitId: string,
  taskRunId: string,
  currentDone: boolean,
) {
  const supabase = await createClient();
  await supabase
    .from("task_runs")
    .update({ done: !currentDone })
    .eq("id", taskRunId);

  revalidatePath(`/vendor/visits/${visitId}`);
}

export async function acknowledgeSectionNote(
  visitId: string,
  label: "cleaning" | "readiness",
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("visit_section_acknowledgements")
    .insert({ visit_id: visitId, label, acknowledged_by: user.id });

  revalidatePath(`/vendor/visits/${visitId}`);
}

// Fallback only — depot marking collection is the primary path (see the
// admin packing dashboard). This exists for when depot hasn't gotten to
// it yet, and still records collected_by so there's an honest audit
// trail either way: which account actually confirmed the handoff.
export async function markOrderCollected(orderId: string, visitId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("orders")
    .update({
      status: "collected",
      collected_at: new Date().toISOString(),
      collected_by: user.id,
    })
    .eq("id", orderId);

  revalidatePath(`/vendor/visits/${visitId}`);
}

export async function markOrderDelivered(orderId: string, visitId: string) {
  const supabase = await createClient();
  await supabase
    .from("orders")
    .update({ status: "delivered", delivered_at: new Date().toISOString() })
    .eq("id", orderId);

  revalidatePath(`/vendor/visits/${visitId}`);
}

// Every host consumable needs an explicit outcome — a quantity needed,
// or "no stock required" — not just silence. That's the whole point of
// replacing the old single-item flag: a genuinely stocked property with
// nothing to order still has to be able to pass, but only by actually
// saying so, per item.
export async function submitConsumablesCheck(
  visitId: string,
  formData: FormData,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: hostConsumables } = await supabase
    .from("host_consumables")
    .select("id, name");

  const items = hostConsumables ?? [];
  const lines: {
    host_consumable_id: string;
    quantity_needed: number | null;
    no_stock_required: boolean;
  }[] = [];
  const problems: string[] = [];

  for (const item of items) {
    const qtyRaw = formData.get(`qty_${item.id}`);
    const noneChecked = formData.get(`none_${item.id}`) === "on";
    const qty = qtyRaw ? parseInt(qtyRaw as string, 10) : 0;

    if (noneChecked && qty > 0) {
      problems.push(
        `${item.name}: choose either a quantity or "no stock needed", not both.`,
      );
      continue;
    }
    if (!noneChecked && (!qty || qty <= 0)) {
      problems.push(
        `${item.name}: enter a quantity or check "no stock needed".`,
      );
      continue;
    }

    lines.push({
      host_consumable_id: item.id,
      quantity_needed: noneChecked ? null : qty,
      no_stock_required: noneChecked,
    });
  }

  if (problems.length > 0) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(problems.join(" "))}`,
    );
  }

  const { data: check, error: headerError } = await supabase
    .from("consumable_checks")
    .insert({ visit_id: visitId, submitted_by: user.id })
    .select("id")
    .single();

  if (headerError || !check) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(
        headerError?.message ?? "Could not submit consumables check.",
      )}`,
    );
  }

  const { error: linesError } = await supabase
    .from("consumable_check_lines")
    .insert(lines.map((line) => ({ ...line, consumable_check_id: check.id })));

  if (linesError) {
    // Don't leave a stuck empty submission behind — visit_id is unique
    // on consumable_checks, so a header with no lines would otherwise
    // block ever retrying this visit's check.
    await supabase.from("consumable_checks").delete().eq("id", check.id);
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(linesError.message)}`,
    );
  }

  revalidatePath(`/vendor/visits/${visitId}`);
}

export async function markRestockOrderCollected(
  orderId: string,
  visitId: string,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("restock_orders")
    .update({
      status: "collected",
      collected_at: new Date().toISOString(),
      collected_by: user.id,
    })
    .eq("id", orderId);

  revalidatePath(`/vendor/visits/${visitId}`);
}

export async function markRestockOrderDelivered(
  orderId: string,
  visitId: string,
) {
  const supabase = await createClient();
  await supabase
    .from("restock_orders")
    .update({ status: "delivered", delivered_at: new Date().toISOString() })
    .eq("id", orderId);

  revalidatePath(`/vendor/visits/${visitId}`);
}

export async function uploadTaskPhoto(
  propertyId: string,
  visitId: string,
  taskRunId: string,
  formData: FormData,
) {
  const file = formData.get("photo");

  if (!(file instanceof File) || file.size === 0) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(
        "Choose a photo to upload.",
      )}`,
    );
  }

  const supabase = await createClient();
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${propertyId}/${taskRunId}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("task-photos")
    .upload(path, file, { contentType: file.type });

  if (uploadError) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(uploadError.message)}`,
    );
  }

  const { error: updateError } = await supabase
    .from("task_runs")
    .update({
      photo_url: path,
      photo_status: "uploaded",
      photo_uploaded_at: new Date().toISOString(),
      reviewed_by: null,
      reviewed_at: null,
      done: true,
    })
    .eq("id", taskRunId);

  if (updateError) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(updateError.message)}`,
    );
  }

  revalidatePath(`/vendor/visits/${visitId}`);
}
