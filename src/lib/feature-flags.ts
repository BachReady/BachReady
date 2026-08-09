import { createClient } from "@/lib/supabase/server";

// Single source of truth lives in the feature_flags table, read through
// the same alcohol_sales_enabled() function the RLS policies use — an env
// var can't gate a database policy, so it can't be the source of truth
// here without risking the app and the database disagreeing about
// whether alcohol is actually on.
export async function isAlcoholSalesEnabled(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("alcohol_sales_enabled");
  return data === true;
}
