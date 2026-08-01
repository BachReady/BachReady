import { setPassword } from "./actions";

type SearchParams = Promise<{ error?: string }>;

export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error } = await searchParams;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Set your password</h1>
        <p className="text-sm text-neutral-500">
          You&apos;re using a temporary password. Set your own before
          continuing.
        </p>
      </div>

      {error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      <form action={setPassword} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          New password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Confirm password
          <input
            name="confirm"
            type="password"
            required
            minLength={8}
            className="rounded border border-neutral-300 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          className="mt-2 rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Set password
        </button>
      </form>
    </div>
  );
}
