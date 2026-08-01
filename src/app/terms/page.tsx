import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed text-neutral-800">
      <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        This is a first draft, written to reflect what the platform actually
        does technically. It has not yet been reviewed by a lawyer and isn&apos;t
        final — some details, including [bracketed] placeholders below, are
        still to be confirmed.
      </p>

      <h1 className="mb-1 text-2xl font-semibold">Terms and Conditions</h1>
      <p className="mb-6 text-neutral-500">Last updated: [date]</p>

      <p className="mb-6">
        By using {BRAND_NAME}
        {" "}
        or the GSop platform, you agree to these terms. There are different
        sections depending on how you&apos;re using the platform — read the
        section(s) that apply to you.
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">1. For guests</h2>
      <ul className="list-disc pl-5">
        <li className="mb-2">
          You don&apos;t need an account to place an order — your private
          link is your access. You&apos;re responsible for keeping that link
          to yourself.
        </li>
        <li className="mb-2">
          Orders are provisioned and stocked by a vendor before or around
          your arrival, as described on the ordering page.
        </li>
        <li className="mb-2">
          Payment is processed securely by Stripe at the time of order.
          [Refund and cancellation policy — TBD, needs a clear stated window
          and process before launch.]
        </li>
        <li>
          We currently do not offer alcohol for order through the platform.
        </li>
      </ul>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        2. For property managers and hosts
      </h2>
      <ul className="list-disc pl-5">
        <li className="mb-2">
          You&apos;re responsible for keeping your account information
          accurate and for the properties you add to the platform.
        </li>
        <li className="mb-2">
          You&apos;re responsible for the working relationship with any
          vendor you assign to your property — the platform provides the
          tools to assign and coordinate, but the underlying vendor
          relationship (payment, scheduling expectations outside the app,
          etc.) is between you and them unless otherwise agreed in writing.
          [This will need updating once the &ldquo;platform takes on
          contractor risk&rdquo; maintenance model is live — that shifts
          responsibility and needs its own clear terms.]
        </li>
        <li>
          Readiness scores and checklist data reflect what&apos;s been
          recorded in the app by a vendor — the platform is a coordination
          and record-keeping tool, not a guarantee of property condition.
          [Liability language here needs a lawyer&apos;s input — this is the
          section most likely to matter if something goes wrong at a
          property.]
        </li>
      </ul>

      <h2 className="mb-2 mt-8 text-lg font-semibold">3. For vendors</h2>
      <ul className="list-disc pl-5">
        <li className="mb-2">
          Your account is created and assigned to you by a property manager
          — you don&apos;t self-register.
        </li>
        <li className="mb-2">
          You&apos;re expected to accurately record completed work and
          upload genuine, current photos when requested.
        </li>
        <li>
          [Payment terms for vendor work go here once finalised — currently
          out of scope for the platform itself per the MVP build.]
        </li>
      </ul>

      <h2 className="mb-2 mt-8 text-lg font-semibold">4. General</h2>
      <ul className="list-disc pl-5">
        <li className="mb-2">
          We may update these terms from time to time; continued use of the
          platform after an update means you accept the changes.
        </li>
        <li className="mb-2">
          These terms are governed by the laws of New Zealand.
        </li>
        <li>Questions about these terms: [contact email].</li>
      </ul>

      <p className="mt-10 text-neutral-500">
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
      </p>
    </main>
  );
}
