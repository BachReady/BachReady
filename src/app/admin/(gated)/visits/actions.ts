"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function assignVisitFulfiller(
  visitId: string,
  formData: FormData,
) {
  const fulfillerId = (formData.get("fulfiller_id") as string) || null;

  const supabase = await createClient();
  await supabase
    .from("visits")
    .update({ fulfiller_id: fulfillerId })
    .eq("id", visitId);

  revalidatePath("/admin/visits");
}
