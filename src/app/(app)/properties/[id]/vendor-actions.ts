"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AddVendorState = {
  error?: string;
  email?: string;
  tempPassword?: string;
  reused?: boolean;
};

function generateTempPassword() {
  return randomBytes(9).toString("base64url");
}

export async function addVendor(
  propertyId: string,
  _prevState: AddVendorState,
  formData: FormData,
): Promise<AddVendorState> {
  const email = (formData.get("email") as string)?.trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return { error: "Enter a valid email address." };
  }

  const admin = createAdminClient();

  const { data: existingAccount } = await admin
    .from("accounts")
    .select("id, role")
    .eq("email", email)
    .maybeSingle();

  let vendorAccountId: string;
  let tempPassword: string | undefined;

  if (existingAccount) {
    if (existingAccount.role !== "vendor") {
      return {
        error: `${email} already has a ${existingAccount.role} account and can't also be a vendor.`,
      };
    }
    vendorAccountId = existingAccount.id;
  } else {
    tempPassword = generateTempPassword();
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { role: "vendor", must_change_password: true },
      });

    if (createError || !created.user) {
      return { error: createError?.message ?? "Could not create vendor account." };
    }
    vendorAccountId = created.user.id;
  }

  const supabase = await createClient();
  const { error: linkError } = await supabase
    .from("property_vendors")
    .upsert(
      { property_id: propertyId, account_id: vendorAccountId, active: true },
      { onConflict: "property_id,account_id" },
    );

  if (linkError) {
    return { error: linkError.message };
  }

  revalidatePath(`/properties/${propertyId}`);

  return { email, tempPassword, reused: !tempPassword };
}

export async function deactivateVendor(
  propertyId: string,
  propertyVendorId: string,
) {
  const supabase = await createClient();
  await supabase
    .from("property_vendors")
    .update({ active: false })
    .eq("id", propertyVendorId);

  revalidatePath(`/properties/${propertyId}`);
}
