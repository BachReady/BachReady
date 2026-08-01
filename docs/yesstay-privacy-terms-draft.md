# Privacy Policy & Terms and Conditions (Draft — for lawyer review before publishing)

*This is a first draft written to reflect what the YesStay/GSop platform actually does technically, based on what's been built so far. It is not final and should not go live until reviewed by a lawyer — particularly the liability and payments sections. Replace all [bracketed] placeholders before use.*

---

## Privacy Policy

**Last updated: [date]**

[Company Name] ("we", "us", "the platform") operates YesStay and the GSop property operations platform. This policy explains what personal information we collect, why, and how it's protected, in line with the Privacy Act 2020 (New Zealand).

### What we collect, and from whom

**Guests** (people ordering provisioning for a stay): name, the arrival and departure dates of your booking, what you order, and payment details — payment card information is collected and stored by our payment processor, Stripe, never by us directly.

**Property managers and hosts**: your name, email address, and the properties you manage or own.

**Vendors** (cleaning contractors using the vendor portal): your name, email address, the properties you're assigned to, and any photos you upload as part of a property readiness check.

We only collect what's needed to provide the service — we don't ask guests for a date of birth, ID documents, or more than the minimum needed to fulfil an order.

### How your access works, and why it's secure

If you're a guest, you don't create an account. You access your order page through a unique, private link sent to you before your stay. That link only works for your own booking, and stops working a few days after your stay ends. Don't forward it to people you don't want to be able to place orders on your behalf.

Property managers and vendors have proper login accounts. Our system is built so that vendors can only ever see the specific properties they're assigned to — never a property manager's full portfolio, and never another vendor's work. This is enforced at the database level, not just hidden in the app's design.

### Who we share information with

- **Stripe** (payments) — processes and stores your payment details. We never see or store your full card number.
- **Supabase** (our hosting and database provider) — stores the information above securely on our behalf. Data may be stored on servers outside New Zealand; we take reasonable steps to ensure it's protected to a comparable standard regardless of location.

We do not sell personal information, and we do not share it with advertisers or unrelated third parties.

### How long we keep information

Guest order and booking records are kept for as long as required for accounting and legal purposes [confirm retention period with accountant/lawyer — commonly 7 years in NZ for financial records], after which they're deleted. Your private ordering link itself stops working a few days after departure even though the underlying record may be retained longer for these purposes.

### Your rights

Under the Privacy Act 2020, you can ask what personal information we hold about you, ask us to correct it if it's wrong, and make a complaint if you think we've handled your information improperly. Contact us at [privacy email address]. If you're not satisfied with our response, you can complain to the Office of the Privacy Commissioner (privacy.org.nz).

### Alcohol-related data

At this stage, the platform does not offer alcohol for order. If that changes in future, this policy will be updated to explain what age-verification information is collected and why, before that feature goes live.

---

## Terms and Conditions

**Last updated: [date]**

By using YesStay or the GSop platform, you agree to these terms. There are different sections depending on how you're using the platform — read the section(s) that apply to you.

### 1. For guests

- You don't need an account to place an order — your private link is your access. You're responsible for keeping that link to yourself.
- Orders are provisioned and stocked by a vendor before or around your arrival, as described on the ordering page.
- Payment is processed securely by Stripe at the time of order. [Refund and cancellation policy — TBD, needs a clear stated window and process before launch.]
- We currently do not offer alcohol for order through the platform.

### 2. For property managers and hosts

- You're responsible for keeping your account information accurate and for the properties you add to the platform.
- You're responsible for the working relationship with any vendor you assign to your property — the platform provides the tools to assign and coordinate, but the underlying vendor relationship (payment, scheduling expectations outside the app, etc.) is between you and them unless otherwise agreed in writing. [This will need updating once the "platform takes on contractor risk" maintenance model is live — that shifts responsibility and needs its own clear terms.]
- Readiness scores and checklist data reflect what's been recorded in the app by a vendor — the platform is a coordination and record-keeping tool, not a guarantee of property condition. [Liability language here needs a lawyer's input — this is the section most likely to matter if something goes wrong at a property.]

### 3. For vendors

- Your account is created and assigned to you by a property manager — you don't self-register.
- You're expected to accurately record completed work and upload genuine, current photos when requested.
- [Payment terms for vendor work go here once finalised — currently out of scope for the platform itself per the MVP build.]

### 4. General

- We may update these terms from time to time; continued use of the platform after an update means you accept the changes.
- These terms are governed by the laws of New Zealand.
- Questions about these terms: [contact email].

---

### Notes for whoever reviews this (delete before publishing)

- Liability sections (2 and the general readiness/condition language) are the highest-priority items for legal review — this draft deliberately uses soft, descriptive language rather than promises, but a lawyer should set the actual liability position.
- Refund/cancellation policy for guest orders isn't defined yet — needs a decision before Milestone 4 (Stripe) goes live with real payments.
- Data retention period for financial records should be confirmed with an accountant, not assumed.
- Once the alcohol compliance question is resolved, both documents need a real section covering however that ends up working, not just the current placeholder.
- Same lawyer conversation as the alcohol question is a natural place to get this reviewed — likely more efficient than two separate engagements.
