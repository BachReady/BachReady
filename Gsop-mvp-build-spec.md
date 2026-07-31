# GSop MVP Build Spec (rev. 2)
**Scope: Operations (readiness/checklists) + Vendor fulfillment portal + YesStay guest ordering, one pilot region.**
Everything else discussed (a dedicated driver marketplace, Maintenance/AI scoping, GSAssets, hotel expansion) is intentionally out of scope for this build. Build this slice first, prove it works with real properties and real guests, then come back for the next one.

**What changed from rev. 1**: the vendor/cleaner portal moved from "later phase" to core scope — it's now milestone 2, right after basic property setup, because it's what actually delivers the "property is ready" value proposition, and it reuses a visit the property's existing cleaner is already making rather than requiring a dedicated driver fleet. Alcohol ordering is deferred to its own milestone at the end, gated on legal advice on the licensing structure (see Section 7) — it's a small share of modeled revenue, so this doesn't block launch.

This document is written to be handed directly to Claude Code, or to a contract engineer, as a starting brief.

---

## 1. What we're building

A web app with three entry points:

- **Property manager portal** (login required) — add properties, define a cleaning/inspection checklist template, see portfolio readiness, review condition photos.
- **Vendor portal** (login required) — for the cleaning contractor already servicing the property. Complete the same cleaning/inspection checklist and upload photos, collect and stock a pre-packed guest order, confirm delivery, and flag consumables that need restocking before the next visit. This is deliberately the same person and the same visit as the checklist work, not a separate delivery role.
- **Guest ordering page** (no login — accessed via a unique link tied to a booking) — browse curated packages and a grocery catalogue, place a provisioning order, and pay. Alcohol is left out of the launch catalogue entirely — see Section 7 before adding it.

No AI job-scoping, no asset register, no multi-property-manager marketplace yet. Orders are sourced and packed by you/your ops team at a hub — the vendor collects the finished order and stocks it, they don't shop.


## 2. Recommended stack

Chosen to minimize what a non-technical founder has to personally operate — no servers to manage.

| Layer | Choice | Why |
|---|---|---|
| Frontend + backend | Next.js (React) | One codebase, one deploy, huge amount of documentation/AI training data behind it |
| Database + auth + file storage | Supabase (managed Postgres) | Handles auth, database, and photo storage as one managed service — no separate services to wire together |
| Payments | Stripe Checkout (hosted) | Stripe holds card data, not you — this keeps you out of PCI compliance scope entirely |
| Hosting | Vercel | Deploys directly from your codebase, free tier is enough for pilot |
| Photo storage | Supabase Storage | Same account as your database, one less integration |

Don't substitute a different stack without a reason — the point of this list is that it's boring and well-documented, which matters more than being technically optimal when you're the one who has to keep it running.

## 3. Data model (MVP only)

```
accounts
  id, email, role ('pm' | 'owner' | 'vendor'), created_at

properties
  id, account_id (owner), name, suburb, region, created_at

property_vendors
  id, property_id, account_id (vendor), active (bool)
  -- links a cleaning contractor to the properties they service

checklist_templates
  id, property_id, label ('cleaning' | 'inspection'), item_text, requires_photo (bool), sort_order

bookings
  id, property_id, guest_name, arrival_at, departure_at, guest_link_token (unique, unguessable)

task_runs
  id, booking_id, checklist_template_id, done (bool), photo_url, photo_status ('none'|'uploaded'|'approved'|'rejected'), reviewed_by, reviewed_at

packages
  id, name, tagline, price_cents, contains_alcohol (bool), item_labels (text[])

catalogue_items
  id, sku, name, unit, price_cents, category, contains_alcohol (bool)

orders
  id, booking_id, status ('received'|'packed'|'collected'|'delivered'), subtotal_cents, delivery_fee_cents, total_cents,
  alcohol_consent_at (timestamp, null if no alcohol), stripe_payment_intent_id, assigned_vendor_id, delivered_at, created_at

order_lines
  id, order_id, package_id (nullable), catalogue_item_id (nullable), quantity, unit_price_cents

consumable_flags
  id, property_id, vendor_id, raised_at, note, status ('open'|'ordered'|'resolved')
  -- vendor-raised "we're low on X for next guest" — feeds HostProcure restocking, not fulfilled in this build
```

Notes:
- `guest_link_token` is how a guest accesses their ordering page with no account — generate it when a booking is created, put it in the guest's pre-arrival message. This mirrors how BellHopt does it and is the right call for reducing guest friction.
- `alcohol_consent_at` being non-null is your compliance record that consent was captured — keep it even after the order is fulfilled. **Do not build the alcohol ordering flow until you've confirmed with a lawyer how ID verification works when the property is unattended at drop-off — see Section 7.**
- `photo_status` on `task_runs` is the real-upload-plus-review flow from the prototype — the vendor uploads, a manager approves or rejects before the task counts as done.
- `property_vendors` is deliberately simple — one or more vendor accounts per property, no marketplace/bidding logic. You're assigning a known contractor, not dispatching to a fleet.
- `consumable_flags` is the vendor-raised signal for host restocking — it's captured in this build so the workflow exists, but actually turning a flag into a purchased order is HostProcure, which is out of scope here.

## 4. Auth model

- **PM/owner**: standard email + password (or magic link) via Supabase Auth. One account can own multiple properties.
- **Vendor**: same auth mechanism, different role. A vendor account is linked to specific properties via `property_vendors` — they only ever see the properties they're assigned to, never a full portfolio or other vendors' work.
- **Guest**: no account. The `guest_link_token` in the URL *is* the auth — treat it like a bearer token: anyone with the link can view and order for that booking, nobody else can. Don't make tokens guessable (use a UUID or similar), and expire them a few days after departure.
- **No roles beyond these three in this build.** A dispatched, multi-vendor marketplace with accept/decline logic comes later, if a property's own cleaner can't cover demand — not in this version.

## 5. Core screens

**PM portal**
1. Login
2. Property list + add property
3. Property detail: checklist template editor (add/reorder cleaning & inspection items, mark which require a photo), assign vendor(s) to the property
4. Booking list per property + add booking (guest name, arrival/departure) — this is where a `guest_link_token` gets generated and where you'd copy the link to send the guest
5. Portfolio dashboard: readiness score per property (same logic as the prototype — % of task_runs complete), filter by status
6. Photo review queue: approve/reject pending photos
7. Orders list: see guest orders per property and their fulfillment stage (read-only here — the vendor updates status)
8. Consumables inbox: flags raised by vendors, marked resolved once restocked (manually for now)

**Vendor portal** (mobile-first — this is used on a phone at the property)
1. Login
2. Assigned properties + upcoming bookings
3. Checklist for the current visit: cleaning + inspection tasks, photo upload per task requiring one
4. If there's an order for this booking: collect confirmation → stock confirmation → mark delivered
5. Raise a consumable flag (short note: what's running low, for next visit)

**Guest ordering page** (`/order/[token]`)
1. Landing: property + arrival info pulled from the booking
2. Curated packages tab
3. Shop the aisles tab (catalogue browse + search)
4. Cart / checkout: Stripe Checkout redirect (no alcohol in the launch catalogue, so no age-gate needed yet — see Section 7 for adding it back later)
5. Confirmation page after payment

You already have working visual references for every one of these screens from the prototypes built earlier in this project — use them as the design spec, not just inspiration. Rebuild them against real data instead of hardcoded seed data.

## 6. Payments flow

1. Guest completes cart → your server creates a Stripe Checkout Session with the order total → redirect guest to Stripe's hosted page.
2. On success, Stripe redirects back and sends a webhook — your server marks the order `received` and stores the `stripe_payment_intent_id` on success, not before. Never trust the redirect alone; always confirm via webhook, since a guest can close the tab before the webhook fires.
3. Refunds/disputes: handle manually via the Stripe dashboard for now — don't build refund UI in this version.

## 7. Compliance notes (don't skip these)

- **Alcohol — resolve this before building the flow, not after.** The vendor typically stocks the property *before* the guest arrives — nobody is present to have their ID checked at the moment of supply, which is how off-license delivery is generally expected to work under the Sale and Supply of Alcohol Act 2012 (compliant NZ operators require ID sighted and a signature at handover, no unattended leaving). This is a genuine conflict with the pre-arrival stocking model, not a minor detail. The specific question for a lawyer: does identity/age verification completed at booking (ID checked against the paying guest, before door access is ever granted) count as a reasonable substitute for in-person sighting at the moment of supply, given self-service check-in doesn't otherwise verify who's actually receiving the alcohol? Don't build `alcohol_consent_at` into a real checkout flow until that's answered. If the answer is no, the fallback options are: exclude alcohol from pre-arrival stocking and only offer it for guest-present handoff (a different, more constrained flow than what's spec'd here), or hold the alcohol feature entirely until this is resolved. Don't guess on this one.
- **Privacy Act 2020 (NZ)**: guest names, arrival dates, and order data are personal information. Have a plain-language privacy notice on the guest ordering page before this goes live with real guests, and don't collect more than you need (you don't need date of birth for age verification — a confirmation checkbox plus whatever ID process you land on above is the pattern used elsewhere in this space).
- **PCI**: using Stripe Checkout (hosted, not embedded card fields) keeps you out of PCI scope. Don't build a custom card entry form later without professional advice.
- **Vendor agreements**: a cleaner taking on collection/stocking/consumables-flagging is extra scope beyond their existing cleaning contract. Have a simple written addendum (what's expected, what it pays) before you ask a vendor to use this portal for real — don't let the app's existence imply a business relationship that doesn't exist yet on paper.

## 8. Build order

1. **Property + checklist CRUD, PM auth, dashboard** — get a PM able to log in, add a property, define a checklist, and see a readiness score. No vendor or guest-facing anything yet.
2. **Vendor accounts + checklist execution + photo upload/review** — vendor logs in, sees their assigned property, works the same checklist, uploads photos, PM reviews. This alone delivers your core "property is ready" value prop.
3. **Guest ordering page, no payment yet** — booking creation, token generation, browse packages/catalogue, build a cart. Confirms the guest-facing data model before money is involved. Leave alcohol packages/items out of the catalogue at this stage.
4. **Stripe Checkout integration** — real payment, webhook handling, order creation, non-alcohol only.
5. **Vendor fulfillment loop** — vendor sees the order for their booking, confirms collected → stocked → delivered. Add the consumables-flag screen here too, since it's the same visit.
6. **Deploy, pilot with one real property and vendor.**
7. **Alcohol ordering** — only after the legal question in Section 7 is resolved. Don't let this block the rest of the pilot.

Each milestone should be a working, deployed increment — not a branch that sits unmerged. Get milestone 1 live on a real (even empty) property before starting milestone 2.

## 9. Explicitly not in this build

A dispatched multi-vendor driver marketplace (accept/decline across a fleet), maintenance job ticketing and AI scoping, GSAssets register, contractor marketplace, multi-region grocery SKU integration, hotel-industry features, brand placement, and the in-home provisioning brand extension. All of these have prototypes or models from earlier planning — none of them belong in the first real build.

## 10. How to use this with Claude Code

Open Claude Code in the folder where you want the project to live, and give it this document plus an instruction like: *"Set up a new Next.js + Supabase project implementing milestone 1 of this spec — property manager auth, property CRUD, and the checklist template editor. Ask me before installing anything or making irreversible changes."* Work through the milestones in order, reviewing and testing each one before moving to the next, rather than asking for the whole system at once.
