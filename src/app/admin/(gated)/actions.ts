"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function recomputeOrderStatus(supabase: SupabaseClient, orderId: string) {
  const { data: lines } = await supabase
    .from("order_lines")
    .select("id, packed, package_id, order_line_package_items(packed)")
    .eq("order_id", orderId);

  const allPacked =
    (lines ?? []).length > 0 &&
    (lines ?? []).every((line) => {
      if (line.package_id) {
        const subItems = line.order_line_package_items ?? [];
        return (
          subItems.length > 0 &&
          subItems.every((s: { packed: boolean }) => s.packed)
        );
      }
      return line.packed;
    });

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
}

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

  if (!error) {
    await recomputeOrderStatus(supabase, orderId);
  }

  revalidatePath("/admin");
}

export async function markOrderCollectedByDepot(orderId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("orders")
    .update({
      status: "collected",
      collected_at: new Date().toISOString(),
      collected_by: user.id,
    })
    .eq("id", orderId);

  revalidatePath("/admin");
}

export async function toggleOrderLinePackageItemPacked(
  orderId: string,
  packageItemId: string,
  currentPacked: boolean,
) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("order_line_package_items")
    .update({ packed: !currentPacked })
    .eq("id", packageItemId);

  if (!error) {
    await recomputeOrderStatus(supabase, orderId);
  }

  revalidatePath("/admin");
}
