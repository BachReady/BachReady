"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function toggleOrderLinePacked(
  orderId: string,
  lineId: string,
  currentPacked: boolean,
) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("order_lines")
    .update({ packed: !currentPacked })
    .eq("id", lineId);

  if (error) {
    // Order lines lock once the order is collected — RLS rejects the
    // update, so there's nothing to recompute.
    revalidatePath("/admin");
    return;
  }

  const { data: lines } = await supabase
    .from("order_lines")
    .select("packed")
    .eq("order_id", orderId);

  const allPacked =
    (lines ?? []).length > 0 && (lines ?? []).every((l) => l.packed);

  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", orderId)
    .single();

  if (order?.status === "received" && allPacked) {
    await supabase
      .from("orders")
      .update({ status: "packed" })
      .eq("id", orderId);
  } else if (order?.status === "packed" && !allPacked) {
    await supabase
      .from("orders")
      .update({ status: "received" })
      .eq("id", orderId);
  }

  revalidatePath("/admin");
}
