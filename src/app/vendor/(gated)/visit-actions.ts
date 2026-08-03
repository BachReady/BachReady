"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function claimVisit(visitId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("visits")
    .update({ fulfiller_id: user.id })
    .eq("id", visitId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect(
      `/vendor?error=${encodeURIComponent(
        "Couldn't claim that visit — it may already be taken.",
      )}`,
    );
  }

  revalidatePath("/vendor");
  redirect(`/vendor/visits/${visitId}`);
}

export async function markVisitComplete(visitId: string) {
  const supabase = await createClient();

  const { data: visit } = await supabase
    .from("visits")
    .select("id, property_id, requires_readiness, properties(subscribed)")
    .eq("id", visitId)
    .single();

  if (!visit) {
    redirect(
      `/vendor?error=${encodeURIComponent("Visit not found.")}`,
    );
  }

  const property = visit.properties as unknown as {
    subscribed: boolean;
  } | null;

  const requiresReadiness =
    visit.requires_readiness ?? property?.subscribed ?? false;

  await supabase
    .from("visits")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      requires_readiness: requiresReadiness,
      cleared_bachready: requiresReadiness ? true : null,
    })
    .eq("id", visitId);

  revalidatePath("/vendor");
  revalidatePath(`/vendor/visits/${visitId}`);
  redirect("/vendor");
}
