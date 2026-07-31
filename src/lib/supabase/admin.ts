import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Server-only. Uses the secret key, which bypasses Row Level Security —
// never import this into a Client Component or anything that ships to
// the browser. Its one job in this app is creating vendor logins, which
// property managers can't do through their own RLS-scoped session.
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
