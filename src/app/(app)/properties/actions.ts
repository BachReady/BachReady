"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createProperty(formData: FormData) {
  const name = (formData.get("name") as string)?.trim();
  const suburb = (formData.get("suburb") as string)?.trim();
  const region = (formData.get("region") as string)?.trim();

  if (!name) {
    redirect("/properties?error=Property name is required");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("properties").insert({
    account_id: user.id,
    name,
    suburb: suburb || null,
    region: region || null,
  });

  if (error) {
    redirect(`/properties?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/properties");
  revalidatePath("/dashboard");
}

export async function deleteProperty(propertyId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("properties")
    .delete()
    .eq("id", propertyId);

  if (error) throw new Error(error.message);

  revalidatePath("/properties");
  revalidatePath("/dashboard");
}
