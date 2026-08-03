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
  label: "cleaning" | "inspection" | "security",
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

export async function raiseConsumableFlag(
  propertyId: string,
  visitId: string,
  formData: FormData,
) {
  const hostConsumableId = formData.get("host_consumable_id") as string;
  const note = (formData.get("note") as string)?.trim() || null;

  if (!hostConsumableId) {
    redirect(
      `/vendor/visits/${visitId}?error=${encodeURIComponent(
        "Choose an item to flag.",
      )}`,
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase.from("consumable_flags").insert({
    property_id: propertyId,
    vendor_id: user.id,
    host_consumable_id: hostConsumableId,
    note,
  });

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
