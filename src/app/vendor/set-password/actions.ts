"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function setPassword(formData: FormData) {
  const password = formData.get("password") as string;
  const confirm = formData.get("confirm") as string;

  if (!password || password.length < 8) {
    redirect(
      "/vendor/set-password?error=" +
        encodeURIComponent("Password must be at least 8 characters."),
    );
  }

  if (password !== confirm) {
    redirect(
      "/vendor/set-password?error=" +
        encodeURIComponent("Passwords don't match."),
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { error: updateError } = await supabase.auth.updateUser({
    password,
  });

  if (updateError) {
    redirect(
      "/vendor/set-password?error=" + encodeURIComponent(updateError.message),
    );
  }

  await supabase
    .from("accounts")
    .update({ must_change_password: false })
    .eq("id", user.id);

  redirect("/vendor");
}
