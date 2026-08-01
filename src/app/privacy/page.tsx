import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed text-neutral-800">
      <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        This is a first draft, written to reflect what the platform actually
        does technically. It has not yet been reviewed by a lawyer and isn&apos;t
        final — some details, including [bracketed] placeholders below, are
        still to be confirmed.
      </p>

      <h1 className="mb-1 text-2xl font-semibold">Privacy Policy</h1>
      <p className="mb-6 text-neutral-500">Last updated: [date]</p>

      <p className="mb-6">
        [Company Name] (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;the
        platform&rdquo;) operates {BRAND_NAME}
        {" "}
        and the GSop property operations platform. This policy explains what
        personal information we collect,
        why, and how it&apos;s protected, in line with the Privacy Act 2020
        (New Zealand).
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        What we collect, and from whom
      </h2>
      <p className="mb-3">
        <strong>Guests</strong>{" "}
        (people ordering provisioning for a stay): name, the arrival and
        departure dates of your booking, what you order, and payment details
        — payment card information is collected and stored by our payment
        processor, Stripe, never by us directly.
      </p>
      <p className="mb-3">
        <strong>Property managers and hosts</strong>: your name, email
        address, and the properties you manage or own.
      </p>
      <p className="mb-3">
        <strong>Vendors</strong>{" "}
        (cleaning contractors using the vendor portal): your name, email
        address, the properties you&apos;re assigned to, and any photos you
        upload as part of a property readiness check.
      </p>
      <p>
        We only collect what&apos;s needed to provide the service — we
        don&apos;t ask guests for a date of birth, ID documents, or more than
        the minimum needed to fulfil an order.
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        How your access works, and why it&apos;s secure
      </h2>
      <p className="mb-3">
        If you&apos;re a guest, you don&apos;t create an account. You access
        your order page through a unique, private link sent to you before
        your stay. That link only works for your own booking, and stops
        working a few days after your stay ends. Don&apos;t forward it to
        people you don&apos;t want to be able to place orders on your behalf.
      </p>
      <p>
        Property managers and vendors have proper login accounts. Our system
        is built so that vendors can only ever see the specific properties
        they&apos;re assigned to — never a property manager&apos;s full
        portfolio, and never another vendor&apos;s work. This is enforced at
        the database level, not just hidden in the app&apos;s design.
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        Who we share information with
      </h2>
      <ul className="mb-3 list-disc pl-5">
        <li className="mb-2">
          <strong>Stripe</strong>{" "}
          (payments) — processes and stores your payment details. We never
          see or store your full card number.
        </li>
        <li>
          <strong>Supabase</strong>{" "}
          (our hosting and database provider) — stores the information above
          securely on our behalf. Data may be stored on servers outside New
          Zealand; we take reasonable steps to ensure it&apos;s protected to
          a comparable standard regardless of location.
        </li>
      </ul>
      <p>
        We do not sell personal information, and we do not share it with
        advertisers or unrelated third parties.
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        How long we keep information
      </h2>
      <p>
        Guest order and booking records are kept for as long as required for
        accounting and legal purposes [confirm retention period with
        accountant/lawyer — commonly 7 years in NZ for financial records],
        after which they&apos;re deleted. Your private ordering link itself
        stops working a few days after departure even though the underlying
        record may be retained longer for these purposes.
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">Your rights</h2>
      <p>
        Under the Privacy Act 2020, you can ask what personal information we
        hold about you, ask us to correct it if it&apos;s wrong, and make a
        complaint if you think we&apos;ve handled your information
        improperly. Contact us at [privacy email address]. If you&apos;re not
        satisfied with our response, you can complain to the Office of the
        Privacy Commissioner (privacy.org.nz).
      </p>

      <h2 className="mb-2 mt-8 text-lg font-semibold">
        Alcohol-related data
      </h2>
      <p>
        At this stage, the platform does not offer alcohol for order. If
        that changes in future, this policy will be updated to explain what
        age-verification information is collected and why, before that
        feature goes live.
      </p>

      <p className="mt-10 text-neutral-500">
        <Link href="/terms" className="underline">
          Terms and Conditions
        </Link>
      </p>
    </main>
  );
}
