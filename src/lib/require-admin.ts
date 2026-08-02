import { createClient } from "@/lib/supabase/server";

// Server actions and route handlers aren't wrapped by a layout's redirect
// logic — that only guards page rendering, not the underlying action/route
// endpoint, which can be invoked directly. Anything that reaches for the
// service-role client (bypassing RLS entirely, e.g. for cost data that's
// column-revoked from every session-scoped role) has to check the caller
// is really an admin itself, since there's no RLS left to fall back on.
export async function requireAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: account } = await supabase
    .from("accounts")
    .select("role")
    .eq("id", user.id)
    .single();

  return account?.role === "admin";
}
