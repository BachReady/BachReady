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
