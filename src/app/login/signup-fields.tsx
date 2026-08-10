"use client";

import { useState } from "react";

type ClientType = "owner" | "pm";

// Placeholder copy only — real terms text to be supplied and swapped in
// here per client type before this ships to real users.
const TERMS_TEXT: Record<ClientType, string> = {
  owner:
    "[Placeholder — Terms and Conditions for a self-managing owner go here. Real copy to be supplied.]",
  pm:
    "[Placeholder — Terms and Conditions for a Property Manager/agent go here. Real copy to be supplied.]",
};

export function SignupFields() {
  const [clientType, setClientType] = useState<ClientType>("owner");

  return (
    <>
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1">I am...</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="client_type"
            value="owner"
            checked={clientType === "owner"}
            onChange={() => setClientType("owner")}
          />
          The owner, and I self-manage my property
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="client_type"
            value="pm"
            checked={clientType === "pm"}
            onChange={() => setClientType("pm")}
          />
          A Property Manager
        </label>
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        {clientType === "owner" ? "Your name" : "Company name"}
        <input
          name="display_name"
          type="text"
          required
          className="rounded border border-neutral-300 px-3 py-2"
        />
      </label>

      <div className="rounded border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600">
        {TERMS_TEXT[clientType]}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="terms_accepted" required className="mt-0.5" />
        I accept the Terms and Conditions above.
      </label>
    </>
  );
}
