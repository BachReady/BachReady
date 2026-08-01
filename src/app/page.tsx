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

  if (account?.role === "vendor") {
    redirect("/vendor");
  }

  if (account?.role === "admin") {
    redirect("/admin");
  }

  redirect("/dashboard");
}
