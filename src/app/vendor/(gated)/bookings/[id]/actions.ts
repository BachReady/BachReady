"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function markTaskDone(
  bookingId: string,
  taskRunId: string,
  currentDone: boolean,
) {
  const supabase = await createClient();
  await supabase
    .from("task_runs")
    .update({ done: !currentDone })
    .eq("id", taskRunId);

  revalidatePath(`/vendor/bookings/${bookingId}`);
}

export async function markOrderCollected(orderId: string, bookingId: string) {
  const supabase = await createClient();
  await supabase
    .from("orders")
    .update({ status: "collected" })
    .eq("id", orderId);

  revalidatePath(`/vendor/bookings/${bookingId}`);
}

export async function markOrderDelivered(orderId: string, bookingId: string) {
  const supabase = await createClient();
  await supabase
    .from("orders")
    .update({ status: "delivered", delivered_at: new Date().toISOString() })
    .eq("id", orderId);

  revalidatePath(`/vendor/bookings/${bookingId}`);
}

export async function raiseConsumableFlag(
  propertyId: string,
  bookingId: string,
  formData: FormData,
) {
  const hostConsumableId = formData.get("host_consumable_id") as string;
  const note = (formData.get("note") as string)?.trim() || null;

  if (!hostConsumableId) {
    redirect(
      `/vendor/bookings/${bookingId}?error=${encodeURIComponent(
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

  revalidatePath(`/vendor/bookings/${bookingId}`);
}

export async function uploadTaskPhoto(
  propertyId: string,
  bookingId: string,
  taskRunId: string,
  formData: FormData,
) {
  const file = formData.get("photo");

  if (!(file instanceof File) || file.size === 0) {
    redirect(
      `/vendor/bookings/${bookingId}?error=${encodeURIComponent(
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
      `/vendor/bookings/${bookingId}?error=${encodeURIComponent(uploadError.message)}`,
    );
  }

  const { error: updateError } = await supabase
    .from("task_runs")
    .update({
      photo_url: path,
      photo_status: "uploaded",
      reviewed_by: null,
      reviewed_at: null,
    })
    .eq("id", taskRunId);

  if (updateError) {
    redirect(
      `/vendor/bookings/${bookingId}?error=${encodeURIComponent(updateError.message)}`,
    );
  }

  revalidatePath(`/vendor/bookings/${bookingId}`);
}
