# Session handoff

## Done this session

- **Cruft retirement**: deleted three pre-spec placeholder rows that
  slipped past migration 0018's cleanup (it only filtered
  `label in ('inspection', 'security')`, so anything mislabeled
  `cleaning` was missed):
  - "Check for water damage" duplicate (cleaning, Lakeside Villa) —
    sibling of the one 0018 already retired from `inspection`.
  - "Doors locked" duplicate (cleaning, Bungalow 10) — same
    lock-check pattern already collapsed into readiness item 6
    elsewhere.
  - Orphaned one-word "Toilet" item (cleaning, Lakeside Villa) — zero
    task_run history.
  - Also cleaned up both associated photos from the `task-photos`
    storage bucket, since a `checklist_templates` cascade delete never
    touches storage — one of those two was itself an orphan left
    behind by 0018's own cascade delete, caught in the process.
- **Auto-seed trigger for new properties** (migrations 0019, 0020):
  every property created before this only ever got a readiness
  checklist because of migration 0018's one-time manual backfill —
  `createProperty` never seeded anything, so every property created
  since 0018 would have shipped with zero readiness items. Fixed with
  a `SECURITY DEFINER` trigger on `properties` (not app code, since a
  PM's own session can only insert `is_custom=true` readiness rows per
  the existing RLS boundary). Verified live: a throwaway property came
  out with exactly six readiness items and zero cleaning rows, nothing
  seeded twice.
- **Restock-order runbook** (`restock-order-runbook.md`): exact SQL
  for hand-progressing a restock order through
  `generated → packed → collected → delivered` via the service role.

- **"Spa Chemical Level"** (cleaning, Bungalow 10) — retired
  (migration 0021). Bungalow 10 confirmed as a test property, not a
  real listing, so this was pre-spec placeholder data like the rest of
  the 0019 batch. Its one task_run had no uploaded photo, so no
  storage cleanup was needed. This closes out the cruft-retirement
  pass entirely — nothing from that list is still open.

All committed: `e79e864`, `a4a2040`, plus migration 0021 (pending
commit).

## Deliberately not done

- **Admin depot dashboard for restock orders** — scoped out as a
  deliberate fast-follow, not needed to run the pilot. Guest orders
  have a packing dashboard; restock orders don't yet, hence the
  runbook.

## Alcohol compliance flow — built but disabled

Feature Area 5 (`BachReady_PM_Subscription_Platform_Spec_2.md`), per the
Host Responsibility Policy (`BachReady_Host_Responsibility_Policy_1.md`,
both at repo root — not `docs/` as first described). BachReady does not
hold an off-licence yet, and **Policy §4.2 / Appendix D leave the core
question open pending legal counsel**: whether the two-point declaration
plus an access-controlled custody chain satisfies s59(3) of the Sale and
Supply of Alcohol Act 2012's "reasonable steps" standard for a model
where alcohol is delivered to an unattended property ahead of guest
arrival. Nothing here ships enabled until that's answered.

Built (migration 0022, pending run):
- **Feature flag** — DB-resident (`feature_flags` table + a
  `alcohol_sales_enabled()` SECURITY DEFINER function), not an env var.
  An env var can't gate a Postgres RLS policy, so the DB and the app
  could disagree about on/off; routing both through the same function
  means flipping it later really is one change, not two to keep in sync.
  Defaults off.
- **Fixed the PM catalogue screen gap** from earlier this session — the
  "PMs manage catalogue items" policy had no alcohol filter on its read
  side at all. Both that policy and the guest-facing one now gate on the
  same flag function.
- **`orders.alcohol_declaration_1_at` / `alcohol_declaration_2_at`** —
  replace the old unused `alcohol_consent_at` column (migration 0005,
  confirmed never referenced anywhere) with the policy's actual
  two-declaration model.
- **Declaration One** (add-to-cart) — built and wired into the guest
  order page, gated behind `contains_alcohol` + the RLS flag (so it's
  literally unreachable while off, not just hidden). Persisted in the
  browser cart for now, since no order exists yet at add-to-cart time.
- **Declaration Two** (final payment) — deliberately not built. No
  checkout step exists yet (Milestone 4/Stripe still open). Left as a
  code comment at the disabled "Continue to payment" button in
  `cart-summary.tsx` marking where it hooks in once that's built.
- **Custody event log** (`alcohol_order_custody_events`) and **incident
  reports** (`alcohol_incident_reports`) — schema and RLS built matching
  Policy §4.1/Appendix B and §7/Appendix C exactly. Vendor-portal UI to
  actually record events isn't built — there's no way to create a real
  alcohol order yet (same Milestone 4 dependency), so wiring UI to an
  unreachable flow would be untestable and likely to rot silently.
- **Guest check-in access code** — policy requires this run through "the
  existing booking check-in flow, not a separate alcohol-specific
  mechanism." That flow doesn't exist yet at all (checked — only
  PM/vendor-facing access-info reveal exists today). Nothing built here;
  `guest_checked_in` is in the custody event type list but nothing
  writes it until a real guest check-in feature exists, and whatever
  that turns out to be, it must not special-case alcohol.

Separately open: a CSV-driven pricing import (`host_consumables.csv`,
`catalogue_items.csv`, 364 real SKUs including 34 alcohol items) was
proposed but not yet built — schema for `price_cents`/`cost_price_cents`
on `host_consumables`, and whether to retire the placeholder starter
catalogue, are both still awaiting a decision.

## Next milestone (not a coding task)

Real vendor pilot for the consumables + readiness pipeline. Until the
depot dashboard exists, restock orders need hand-progressing via
`restock-order-runbook.md`. Vendor time-to-complete on the consumables
form is the number to capture from the pilot — it feeds directly into
the subscription pricing model.
