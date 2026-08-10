"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signUp(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const clientType = formData.get("client_type") as string;
  const displayName = (formData.get("display_name") as string)?.trim();
  const termsAccepted = formData.get("terms_accepted") === "on";

  if (clientType !== "owner" && clientType !== "pm") {
    redirect(
      `/login?mode=signup&error=${encodeURIComponent("Choose an account type.")}`,
    );
  }

  if (!displayName) {
    redirect(
      `/login?mode=signup&error=${encodeURIComponent("Enter your name or company name.")}`,
    );
  }

  if (!termsAccepted) {
    redirect(
      `/login?mode=signup&error=${encodeURIComponent("You must accept the Terms and Conditions to continue.")}`,
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role: clientType, display_name: displayName } },
  });

  if (error) {
    redirect(
      `/login?mode=signup&error=${encodeURIComponent(error.message)}`,
    );
  }

  if (!data.session) {
    // Project has "confirm email" enabled — no session until the user
    // clicks the link in their inbox.
    redirect("/login?checkEmail=1");
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
