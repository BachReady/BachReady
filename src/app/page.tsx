import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: account } = await supabase
    .from("accounts")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!account) {
    // Same orphaned-session case as (app)/layout.tsx: redirecting to
    // /login while still authenticated would just bounce back to "/" via
    // proxy.ts. Terminate the session for real instead — directly, not via
    // the shared signOut() action, since that calls revalidatePath(),
    // which isn't allowed during a render pass.
    await supabase.auth.signOut();
    redirect("/login");
  }

  if (account?.role === "vendor") {
    redirect("/vendor");
  }

  if (account?.role === "admin") {
    redirect("/admin");
  }

  redirect("/dashboard");
}
