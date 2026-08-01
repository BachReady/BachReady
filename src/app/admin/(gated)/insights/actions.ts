"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function markFlagOrdered(id: string) {
  const supabase = await createClient();
  await supabase
    .from("consumable_flags")
    .update({ status: "ordered" })
    .eq("id", id);
  revalidatePath("/admin/insights");
}

export async function markFlagResolved(id: string) {
  const supabase = await createClient();
  await supabase
    .from("consumable_flags")
    .update({ status: "resolved" })
    .eq("id", id);
  revalidatePath("/admin/insights");
}
