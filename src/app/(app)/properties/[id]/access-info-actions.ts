"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { encryptField } from "@/lib/access-info-crypto";

export async function updateAccessInfo(propertyId: string, formData: FormData) {
  const doorCode = (formData.get("door_code") as string)?.trim();
  const alarmCode = (formData.get("alarm_code") as string)?.trim();
  const keyBoxCode = (formData.get("key_box_code") as string)?.trim();
  const hvacInstructions = (formData.get("hvac_instructions") as string)?.trim();

  const supabase = await createClient();

  await supabase.from("property_access_info").upsert(
    {
      property_id: propertyId,
      door_code_encrypted: doorCode ? encryptField(doorCode) : null,
      alarm_code_encrypted: alarmCode ? encryptField(alarmCode) : null,
      key_box_code_encrypted: keyBoxCode ? encryptField(keyBoxCode) : null,
      hvac_instructions_encrypted: hvacInstructions
        ? encryptField(hvacInstructions)
        : null,
    },
    { onConflict: "property_id" },
  );

  revalidatePath(`/properties/${propertyId}`);
}
