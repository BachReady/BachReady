import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { signIn, signUp } from "./actions";
import { SignupFields } from "./signup-fields";

type SearchParams = Promise<{
  mode?: string;
  error?: string;
  checkEmail?: string;
}>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const mode = params.mode === "signup" ? "signup" : "signin";
  const error = params.error ?? null;
  const checkEmail = params.checkEmail === "1";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold">{BRAND_NAME}</h1>
      <p className="mb-6 text-sm text-neutral-500">Property manager portal</p>

      <div className="mb-6 flex gap-4 border-b border-neutral-200">
        <Link
          href="/login"
          className={`pb-2 text-sm font-medium ${
            mode === "signin"
              ? "border-b-2 border-neutral-900 text-neutral-900"
              : "text-neutral-400"
          }`}
        >
          Sign in
        </Link>
        <Link
          href="/login?mode=signup"
          className={`pb-2 text-sm font-medium ${
            mode === "signup"
              ? "border-b-2 border-neutral-900 text-neutral-900"
              : "text-neutral-400"
          }`}
        >
          Create account
        </Link>
      </div>

      {checkEmail && (
        <p className="mb-4 rounded bg-blue-50 p-3 text-sm text-blue-700">
          Check your email to confirm your account, then sign in.
        </p>
      )}
      {error && (
        <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form
        action={mode === "signin" ? signIn : signUp}
        className="flex flex-col gap-3"
      >
        {mode === "signup" && <SignupFields />}
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input
            name="email"
            type="email"
            required
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input
            name="password"
            type="password"
            required
            minLength={6}
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          className="mt-2 rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="mt-6 flex gap-4 text-xs text-neutral-400">
        <Link href="/privacy" className="hover:text-neutral-600">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-neutral-600">
          Terms and Conditions
        </Link>
      </p>
    </main>
  );
}
