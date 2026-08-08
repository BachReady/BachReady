"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type Label = "cleaning" | "readiness";

export async function updateProperty(propertyId: string, formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  const suburb = (formData.get("suburb") as string)?.trim();
  const region = (formData.get("region") as string)?.trim();

  const supabase = await createClient();
  await supabase
    .from("properties")
    .update({ name, suburb: suburb || null, region: region || null })
    .eq("id", propertyId);

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/properties");
  revalidatePath("/dashboard");
}

// Anything added through this form is the PM's own request, never a
// BachReady default — those only ever come from the readiness seed.
// is_custom/added_by is what makes that distinction enforceable at the
// RLS layer, not just a label in the UI.
export async function addChecklistItem(
  propertyId: string,
  label: Label,
  formData: FormData,
) {
  const itemText = (formData.get("item_text") as string)?.trim();
  if (!itemText) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: existing } = await supabase
    .from("checklist_templates")
    .select("sort_order")
    .eq("property_id", propertyId)
    .eq("label", label)
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextOrder = (existing?.[0]?.sort_order ?? -1) + 1;

  await supabase.from("checklist_templates").insert({
    property_id: propertyId,
    label,
    item_text: itemText,
    sort_order: nextOrder,
    is_custom: true,
    added_by: user.id,
  });

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/dashboard");
}

export async function deleteChecklistItem(
  propertyId: string,
  itemId: string,
) {
  const supabase = await createClient();
  await supabase.from("checklist_templates").delete().eq("id", itemId);

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/dashboard");
}

export async function toggleRequiresPhoto(
  propertyId: string,
  itemId: string,
  current: boolean,
) {
  const supabase = await createClient();
  await supabase
    .from("checklist_templates")
    .update({ requires_photo: !current })
    .eq("id", itemId);

  revalidatePath(`/properties/${propertyId}`);
}

export async function toggleSubscribed(propertyId: string, current: boolean) {
  const supabase = await createClient();
  await supabase
    .from("properties")
    .update({ subscribed: !current })
    .eq("id", propertyId);

  revalidatePath(`/properties/${propertyId}`);
}

export async function saveSectionNote(
  propertyId: string,
  label: Label,
  formData: FormData,
) {
  const note = (formData.get("note") as string)?.trim();
  const supabase = await createClient();

  if (!note) {
    await supabase
      .from("property_section_notes")
      .delete()
      .eq("property_id", propertyId)
      .eq("label", label);
  } else {
    await supabase
      .from("property_section_notes")
      .upsert(
        { property_id: propertyId, label, note, updated_at: new Date().toISOString() },
        { onConflict: "property_id,label" },
      );
  }

  revalidatePath(`/properties/${propertyId}`);
}

export async function moveChecklistItem(
  propertyId: string,
  label: Label,
  itemId: string,
  direction: "up" | "down",
) {
  const supabase = await createClient();

  const { data: items } = await supabase
    .from("checklist_templates")
    .select("id, sort_order")
    .eq("property_id", propertyId)
    .eq("label", label)
    .order("sort_order", { ascending: true });

  if (!items) return;

  const index = items.findIndex((i) => i.id === itemId);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || swapWith < 0 || swapWith >= items.length) return;

  const a = items[index];
  const b = items[swapWith];

  await supabase
    .from("checklist_templates")
    .update({ sort_order: b.sort_order })
    .eq("id", a.id);
  await supabase
    .from("checklist_templates")
    .update({ sort_order: a.sort_order })
    .eq("id", b.id);

  revalidatePath(`/properties/${propertyId}`);
}
