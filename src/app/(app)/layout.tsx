import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
    // An authenticated session with no matching accounts row is orphaned,
    // not just unauthorized — redirecting to /login while the session is
    // still live would bounce right back here (proxy.ts sends any
    // authenticated user away from /login). Terminate the session for
    // real so the next request is genuinely unauthenticated. Signs out
    // directly (not via the shared signOut() action) because that action
    // calls revalidatePath(), which Next.js doesn't allow during a render
    // pass — only from a Server Action/Route Handler.
    await supabase.auth.signOut();
    redirect("/login");
  }

  if (account.role === "vendor") {
    redirect("/vendor");
  }

  if (account.role === "admin") {
    redirect("/admin");
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <nav className="flex gap-4 text-sm font-medium text-neutral-700">
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/properties">Properties</Link>
            <Link href="/catalogue">Catalogue</Link>
            <Link href="/reviews">Reviews</Link>
          </nav>
          <form action={signOut}>
            <button
              type="submit"
              className="text-sm text-neutral-500 hover:text-neutral-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
    </div>
  );
}
