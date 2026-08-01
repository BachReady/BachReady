import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function AdminGatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: account } = await supabase
    .from("accounts")
    .select("must_change_password")
    .eq("id", user.id)
    .single();

  if (account?.must_change_password) {
    redirect("/admin/set-password");
  }

  return <>{children}</>;
}
