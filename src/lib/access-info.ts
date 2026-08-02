import { createClient } from "@/lib/supabase/server";
import { decryptField } from "@/lib/access-info-crypto";

export type DecryptedAccessInfo = {
  doorCode: string | null;
  alarmCode: string | null;
  keyBoxCode: string | null;
  hvacInstructions: string | null;
} | null;

// Reads and decrypts a property's access info, logging the view. RLS on
// property_access_info already enforces who's allowed to see the row at
// all (PM always; vendor only inside their booking window) — if that
// returns nothing, there's nothing to decrypt and nothing to log.
export async function getDecryptedAccessInfo(
  propertyId: string,
): Promise<DecryptedAccessInfo> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("property_access_info")
    .select(
      "door_code_encrypted, alarm_code_encrypted, key_box_code_encrypted, hvac_instructions_encrypted",
    )
    .eq("property_id", propertyId)
    .maybeSingle();

  if (!data) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await supabase.from("property_access_log").insert({
      property_id: propertyId,
      account_id: user.id,
    });
  }

  return {
    doorCode: data.door_code_encrypted
      ? decryptField(data.door_code_encrypted)
      : null,
    alarmCode: data.alarm_code_encrypted
      ? decryptField(data.alarm_code_encrypted)
      : null,
    keyBoxCode: data.key_box_code_encrypted
      ? decryptField(data.key_box_code_encrypted)
      : null,
    hvacInstructions: data.hvac_instructions_encrypted
      ? decryptField(data.hvac_instructions_encrypted)
      : null,
  };
}
