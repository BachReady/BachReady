"use client";

import { useActionState } from "react";
import { addVendor, type AddVendorState } from "./vendor-actions";

const initialState: AddVendorState = {};

export function AddVendorForm({ propertyId }: { propertyId: string }) {
  const [state, formAction, pending] = useActionState(
    addVendor.bind(null, propertyId),
    initialState,
  );

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex gap-2">
        <input
          name="email"
          type="email"
          placeholder="Vendor email"
          required
          className="flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Adding…" : "Assign vendor"}
        </button>
      </form>

      {state.error && (
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      {state.email && state.tempPassword && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">
            Account created for {state.email} — share this with them now,
            it won&apos;t be shown again:
          </p>
          <p className="mt-2 font-mono text-base select-all">
            {state.tempPassword}
          </p>
          <p className="mt-2 text-xs text-amber-700">
            They&apos;ll be required to set their own password the first
            time they log in.
          </p>
        </div>
      )}

      {state.email && state.reused && (
        <p className="rounded bg-green-50 p-3 text-sm text-green-700">
          {state.email} already has a vendor account — linked to this
          property.
        </p>
      )}
    </div>
  );
}
