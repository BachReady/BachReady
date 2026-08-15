# Session handoff

## Admin package builder (migration 0029) — shipped and verified live — 2026-08-15

Packages move from PM-editable (name/price/free-text labels, never
actually linked to real catalogue items) to a real admin-only build
flow. Prompted by a straight question — "is the package-building
mechanism actually functional?" — the honest answer at the time was no:
the only rows `package_items` ever had came from migration 0007's
hardcoded seed inserts for the three starter packages, now retired.
Nothing in the app, PM or admin, had ever written to that table.

Product decision behind the rebuild: BachReady builds every package
centrally, guests buy them and PMs/hosts buy them as gifts, nobody
downstream edits contents. Two requirements followed and both are now
enforced at the schema layer, not just in the UI:

- **A package can't be published with zero contents.** `packages` gets
  a real `published` boolean, separate from the existing `retired` flag
  (draft vs. withdrawn are different states, conflating them would make
  admin UI wording lie). A trigger blocks `published = true` while
  `package_items` is empty for that package, and a second trigger
  auto-drops `published` back to `false` if a package's last item is
  removed — the "live, zero items" state doesn't exist, not even
  transiently. This closes a real silent-failure gap: before this,
  emptied `order_line_package_items` from a checkout with no error
  anywhere.
- **Editing a package can never rewrite a past order.** Confirmed, not
  assumed: `order_line_package_items` has no FK back to `package_items`
  at all, and the only thing that ever writes it is a single `AFTER
  INSERT ON order_lines` trigger. Verified live with a real throwaway
  order — placed an order against a package, then edited that package's
  price, its curator_note, and its contents (removed one item, changed
  another's quantity, added a new one). The placed order's
  `unit_price_cents` and `order_line_package_items` were both
  byte-for-byte unchanged afterward. 14/14 verification checks passed;
  full list and methodology in this session's transcript, not
  duplicated here.

`item_labels` (free-text chips, never linked to anything real) is
dropped outright — superseded by `curator_note`, which migration 0028
had already added to the schema but never wired into any UI or query.
Finishing that connection, not adding a new field. A
`contents_updated_at`/`summary_updated_at` pair drives a staleness
badge in the new admin screen when contents change after the summary
was last edited, so a rewritten package can't silently drift out of
sync with its own written description.

New `/admin/packages` screen: search-and-add catalogue items with
quantity, a permanent "computed from contents vs. selling price"
comparison so margin drift from changing contents is visible instead of
silent, publish/retire lifecycle controls, and hard-delete blocked (in
favor of retire) for any package with real order history — the same
`order_lines` XOR-constraint hazard migration 0023 already hit once,
checked here before removing PM write access, not discovered by
breaking it live again.

PM `/catalogue` screen keeps `catalogue_items` management only; package
CRUD and CSV import/export removed — confirmed via full grep first that
nothing with order history depended on that code path, so this was a
safe removal, not a soft-retire situation.

Merged to `main` (`56d6898`) after the live verification pass above.

## Real gap found while testing this: there is no "forgot password" flow

Not part of tonight's build — surfaced because the real admin password
got lost mid-session and had to be recovered by hand. There is no
password-reset UI, no reset-email flow, no `/auth/callback` route —
nothing. The only way back in today is a one-off script against the
service-role key: set a temporary password directly via the Supabase
admin API, flip `accounts.must_change_password = true`, and let the
already-built `/admin/set-password` screen force a real one on next
login. That screen exists and works — it's the *path in* that's
missing.

This matters beyond tonight: a real host or PM who forgets their
password has no self-service way back into their account at all. Worth
treating as a real gap to close, not a one-off inconvenience — probably
belongs on the build-order list alongside Stripe, not as a someday item.

## Test login walkthrough infrastructure — created, not cleaned up (deliberately)

Three throwaway-but-persistent accounts exist for manually walking
through every portal: `test-pm@bachready.test` (role `pm`, owns "PM
Test Property"), `test-host@bachready.test` (role `owner`, owns "Host
Test Property"), `test-vendor@bachready.test` (role `vendor`, assigned
to both properties). Each property has one booking, so both have a real
guest ordering link. Passwords were generated and shared directly, not
committed anywhere in the repo — same discipline as the real account
passwords earlier this project (2026-08-10 entry below).

Unlike every other piece of throwaway test data this project has
created and torn down, this batch is intentionally **left in place** —
it's infrastructure for the next task, not leftover debris. Both
properties' guest links currently show zero packages, since the only
three that ever existed are retired and the verification package from
tonight was cleaned up after its checks passed — building a real
package via the new `/admin/packages` screen is the natural first thing
to try against this setup.

## Next up: full page/workflow walkthrough (not a coding task yet)

Stated reason: the app is glitchy and needs polish. Plan is to click
through every page and workflow across all four portals (PM, host,
vendor, admin) plus the guest ordering flow, using the test logins
above, and log concrete observations rather than fixing anything
in-flight — triage and prioritize once the full list exists, rather
than patching whatever's hit first.

## Producer provenance (migration 0028) — applied and verified live — 2026-08-12

Structured provenance to replace catalogue_items' free-text `origin_story`
— one prose field per item meant every entry was written differently and
"place" could never be reliably pulled back out of it, which matters once
you're past a couple dozen items (we're at 364). Full proposal confirmed
and built: a real `producers` table, not the flat-columns shortcut.

**Migration run, all four required checks in
`producer-provenance-migration-verification.md` passed live** (you ran
these yourself against a real anon session — I don't have DB access from
this environment): catalogue_items' `producer_id`/`claim` columns readable
by anon (values `null`, as expected — nothing backfilled yet); a throwaway
producers row was insertable via the service role, then readable back by
anon (RLS + grant both correct); an anon insert attempt to `producers`
returned `401` (writes correctly blocked); throwaway row cleaned up
afterward with zero left behind. The optional authenticated/PM read
spot-check was offered and skipped — check 1 passing already covers it,
since the grant statement targets `anon, authenticated` in one line.

Schema (migration `0028_producer_provenance.sql`):
- **`producers`**: `id, name (unique), place, story, verified_at,
  created_at`. RLS enabled, one policy — anon+authenticated can `select`
  (storefront is public), no insert/update/delete policy at all, so
  writes are service-role (CSV importer) only. Grants explicitly
  revoked-then-re-granted (select only) rather than left on whatever the
  project's default privileges happen to be for a new table.
- **`catalogue_items.producer_id`** (nullable FK to producers) and
  **`claim`** (nullable, ≤90 chars, checked at both the DB and the CSV
  importer) — both explicitly granted select/insert/update to
  anon/authenticated, since catalogue_items has been column-locked since
  migration 0009 and new columns don't inherit that grant automatically
  (this exact gotcha is why the verification file above matters — a
  missed grant here fails silently as "page shows nothing," not as a
  migration error).
- **`packages.curator_note`** (nullable) — no grant needed, `packages` has
  never been column-locked.
- **`host_consumables.origin_story`** — dropped outright, not replaced.
  host_consumables was never going to get a producer concept; carrying a
  second unused provenance model made no sense. `host_consumables.csv`
  in the repo already has this column stripped to match.

Admin CSV import/export (`src/app/admin/(gated)/catalogue/`):
extended the existing importer, not a new one. `producers.csv` import (new
section on the admin catalogue screen) must run **before**
`catalogue_items.csv` — the catalogue importer resolves each row's
`producer_name` against producers already in the table and rejects the
row (not a silent skip) if the name doesn't match exactly, so provenance
can never get invented at import time the way a free-text field invited.
`catalogue_items.csv` export now includes `producer_name` (joined) and
`claim`; host_consumables export/import both drop `origin_story`.

**Deliberately not done — content, not code**: `producers.csv` in the
repo is header-only (no real producer rows), and `catalogue_items.csv` is
untouched (no item references a producer yet). Writing real,
gazetteer-verified producer entries for a meaningful slice of 364 items is
a separate pass — same reasoning as not inventing origin_story ever was,
just formalized: don't fabricate provenance to fill a column.

## Repo now on GitHub — 2026-08-12

The repo is now on GitHub at `github.com/BachReady/BachReady`, with local
`main` pushed and tracking `origin/main`.

## End of day — 2026-08-10

Working tree clean, everything committed, HEAD at `17e3792`. All
migrations through **0027** are live and verified. Nothing uncommitted,
nothing mid-flight.

**Closed today**: cruft retirement (incl. Spa Chemical Level, migration
0021), the alcohol compliance flow built-but-disabled (0022), real
supplier pricing import + soft-retire of placeholder catalogue content
(0023–0025 — closes build-order item 6), the PM dashboard rebuild with
real per-property data (0026 — closes build-order item 4), the orphaned-
session auth fix, and client-type signup (`role='owner'`/`'pm'`, 0027).
Also swept the whole codebase for the `select("*")`-on-a-locked-column
bug class the dashboard work surfaced: two real violations found and
fixed (PM catalogue screen, guest ordering page — guests could not
browse the real catalogue at all before this), zero others found on
re-sweep, standing rule documented at the top of this file so it doesn't
get reintroduced.

**Next up**:
- **Build-order item 5 (Stripe/Milestone 4)** — the next real open item
  on the spec's build order, bigger scope than anything done today.
- **Signup email-confirmation path** — deliberately left for you to test
  yourself once this project's email rate limit resets; everything else
  about signup (trigger, role/display_name, RLS parity) is verified live
  via the admin API already.
- **Client-type/owner-payer full model** — still on hold pending your
  own strategy decision; today only built the scaled-down version
  (cosmetic labelling, no owner/payer separation).
- **Real vendor pilot** (not a coding task) — still the eventual
  milestone for the consumables + readiness pipeline; restock orders
  still need hand-progressing via `restock-order-runbook.md` until the
  depot dashboard exists.

## Standing rule: never `select("*")` on a column-locked table

Postgres throws a permission error the moment a query touches a column a
role has no grant on — it does not silently omit that column the way RLS
silently omits rows. `select("*")` (or a bare `.select()` after an
insert/update, which defaults to the same thing) expands to every
column, so it hits this every time against a table with a locked column,
for any session-scoped client (PM, vendor, admin's own session, guest
anon key). It presents as "this page shows nothing" or "this page is
completely empty," with no error surfaced anywhere obvious — it will not
get traced back to the migration that locked the column down. Always
use an explicit column list on these tables from a session client.
`createAdminClient()` (service role) bypasses this entirely and is fine
with `select("*")` regardless.

Tables with a column-level lock today (grep `revoke select` across
`supabase/migrations/*.sql` to re-check if this list is ever stale):
- **`catalogue_items`** — `cost_price_cents` locked from `anon` and
  `authenticated` (migration 0009).
- **`host_consumables`** — `cost_price_cents`, `stocked`,
  `quantity_on_hand`, `low_stock_threshold` locked from `authenticated`
  (migration 0009) — note `authenticated` only, this table was never
  anon-facing to begin with.
- **`order_lines`** — `unit_cost_price_cents` locked from `anon` and
  `authenticated` (migration 0009); write access is separately narrow
  too — insert allows `order_id, package_id, catalogue_item_id,
  quantity, unit_price_cents, packed`, update allows only `packed`.
- **`feature_flags`** — `revoke all` from `anon`/`authenticated`
  (migration 0022) — not reachable via `select("*")` since it has no
  session-client grant at all; only readable through the
  `alcohol_sales_enabled()` SECURITY DEFINER function.

Full codebase sweep done 2026-08-10 (prompted by finding the guest
ordering page and PM catalogue page both broken this way): those two
were the only two `select("*")` violations found across the whole
`src/` tree. Every other query against these tables already uses an
explicit column list or the service-role client. Re-sweep with:
`grep -rn 'from("catalogue_items")\|from("host_consumables")\|from("order_lines")' src/ -A1 | grep -B1 '\.select('`
— then check any bare `.select()` args against the locked-column lists
above.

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

All committed: `e79e864`, `a4a2040`, `6404939` (migration 0021).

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

Built and run (migration 0022):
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

## Real pricing import — done (migrations 0023–0025)

`host_consumables.csv` (66 rows) and `catalogue_items.csv` (298 rows,
including all 34 alcohol SKUs) are live. `host_consumables` now has real
pricing for the first time (`price_cents`, `cost_price_cents` — the
latter locked from `authenticated` the same way as everywhere else cost
data lives). The old placeholder content (13 starter `catalogue_items`,
8 starter `host_consumables`, 3 starter `packages`) is retired via a new
`retired` boolean gated at the RLS layer, not deleted — deleting turned
out to be unsafe, on two independent constraints:

- `package_items`/`order_line_package_items` (`on delete restrict`) —
  11 of the 13 starter catalogue items are real package contents, 7 of
  those have actual order history against **Demo Beach House**
  (confirmed still an active testing property — its readiness checklist
  was regenerated on 2026-08-08, this session's own rework).
- `order_lines`'s own check constraint (exactly one of
  `package_id`/`catalogue_item_id` non-null) — nulling `package_id` via
  cascade would have left both null on 2 real order lines.

Two independent constraints blocking the same delete is the schema
saying soft-retire should be the default for anything with transactional
history behind it, not a fallback reached for after a delete fails —
worth remembering for any future cleanup pass.

Soft-retiring surfaced a real gap this session's own testing caught
before it shipped: `packages`/`catalogue_items` never had an admin-bypass
or vendor-ownership RLS policy — both roles were silently relying on the
same guest-facing catch-all. Adding `retired = false` to that catch-all
(correctly) hid retired rows from guests/PMs, but also (incorrectly)
blinded the admin packing dashboard and vendor visit page to their own
real historical order contents — proven live with real vendor/admin/PM
sessions, not assumed. Fixed in 0024. That fix itself briefly broke
*all* guest catalogue browsing (not just retired items) — the new
policies referenced `order_lines`/`orders` in a subquery without scoping
`to authenticated`, so Postgres tried to privilege-check those tables
for the `anon` role too and threw instead of filtering. Fixed in 0025.
Both breaks were caught and reverted within the same session, live, via
real anon/PM/vendor/admin sessions — not left for a future one to find.

Also fixed while building the importer: `supabase-js`'s `upsert()`
includes any key present on a row object — even `id: undefined` — in the
generated column list, sending it through as an explicit `null`. The
CSV importers now strip `id` outright for insert-only rows rather than
leaving it `undefined`.

All 4 RLS/data proofs were run against real sessions (not just reasoning
from the policy text): retired catalogue item and retired package both
confirmed invisible to a real guest (anon) session and a real PM
session; the 2 Demo Beach House order lines confirmed showing their real
package names to real vendor and admin sessions. Three test accounts
(PM, vendor, one admin — `ashleypaulnz@gmail.com`) had their passwords
temporarily reset for this testing, then **rotated to fresh permanent
passwords afterward** (saved to the password manager, not left in this
file) — the temporary testing passwords are confirmed dead (`invalid_
credentials` on login attempt), verified live alongside confirming the
new passwords work.

## Build-order item 6 (catalogue content overhaul) — done

`bachready-rework-spec.md` §11 item 6 called this a content task, not a
coding task: replace the generic starter catalogue with real, named NZ
producers, `origin_story` as the main event, real pricing. The real
pricing import above *is* that item — 298 named catalogue SKUs (34
alcohol, correctly gated behind the disabled flag) and 66 named host
consumables, both with real `origin_story`/`is_local_nz`/pricing data,
replacing the 13+8 generic starter placeholders. No longer outstanding.

## Build-order item 4 (host/PM home view) — done

`src/app/(app)/dashboard/page.tsx` fully rewritten — the stale version
(portfolio setup-completeness score, broken since migration 0018 removed
the `inspection` label it depended on) is gone. Per property: next
arrival, visit status, readiness state, photos awaiting review,
consumables spend this month in real dollars, per the spec's framing
("Is my property BachReady for the next guest — and what has it cost me
this month?").

Two things done deliberately, not just conveniently:
- Readiness is computed directly from `task_runs` joined to
  `checklist_templates` filtered to `label = 'readiness'`, never from
  `visits.cleared_bachready` — that flag is set unconditionally true on
  visit completion whenever readiness was required, with no check that
  every readiness item actually finished.
- Consumables spend uses `host_consumables.price_cents` (what the host
  is billed), never `cost_price_cents` (what BachReady pays) — proven
  live, not assumed: a real PM session was tested against the exact
  join shape requesting `cost_price_cents` and got a permission error,
  not a silent leak.

Building this surfaced one more real schema gap, same pattern as the
packages/catalogue_items one above: `host_consumables` has only ever had
row-level policies for `vendor` and `admin` (migration 0007) — no PM
policy has ever existed. Migration 0023's column grant to `authenticated`
was necessary but not sufficient; RLS was blocking the row before the
column grant even mattered. Caught live (a real PM session's join
returned the restock line but `host_consumables: null`), fixed in
migration 0026 (mirrors "Vendors can view host consumables" exactly,
for the `pm`/`owner` roles — `host_consumables` is a global catalog like
`catalogue_items`, nothing row-specific to restrict on). Verified live
end-to-end afterward with a real throwaway restock order: the dashboard
correctly showed $7.80 for 10 units at $0.78, then $0.00 again once the
test data was removed. `retired` catalogue items/packages don't affect
this figure at all — `host_consumables`/`restock_orders` never got a
`retired` concept, so there's nothing to filter there.

Build order item 4 is closed. Item 5 (Stripe/Milestone 4) is the next
open item on the spec's build order — bigger scope than anything above.

## Auth: orphaned-session fix

`(app)/layout.tsx` had no handling for an authenticated user with no
matching `accounts` row — it fell through and rendered the full PM
dashboard rather than failing closed, unlike the admin/vendor layouts.
Not exploitable (RLS blocks the data regardless), but a real silent
failure mode, requested as an isolated fix ahead of any client-type/
owner-entity design work (that's on hold, pending a strategy decision).

Fixing it live surfaced a second, connected bug: redirecting to `/login`
while the session is still authenticated bounces straight back via
`proxy.ts`'s "authenticated users get sent away from `/login`" rule —
landing back on `/`, which had the identical missing-account gap. Both
`(app)/layout.tsx` and `src/app/page.tsx` now actually terminate the
orphaned session (`supabase.auth.signOut()` + `redirect`, not the shared
`signOut()` action — that calls `revalidatePath()`, which Next.js
doesn't allow during a render pass). Verified end-to-end with a real
authenticated user whose `accounts` row was removed: `/dashboard`,
`/admin`, and `/` all now resolve cleanly to `/login` with no loop.
Confirmed no regression for real accounts afterward.

## Client-type signup (simple version — no owner/payer separation)

Scaled down from the full three-party PM/agent/owner model discussed
earlier (that's still on hold, pending a strategy decision) to just:
capture client type at signup, same permissions, same schema. Signup now
has a type selector ("I am the owner and self-manage" → `role='owner'`,
"Property Manager" → `role='pm'`) plus a display-name field, both passed
through `handle_new_user()`'s existing metadata path (migration 0027 —
adds `accounts.display_name`, updates the trigger to read it). Placeholder
T&Cs text shown per type (`src/app/login/signup-fields.tsx`), flagged
inline for real copy to be supplied. Dashboard title becomes "{name}'s
BachReady Dashboard" (owner) or "{name} Management Dashboard" (pm) —
falls back to the plain "Dashboard" title for every account that predates
`display_name` (all of today's real accounts), so this is additive, not
a breaking change.

**`role='owner'` parity verified live, not assumed**: signed up a real
owner account (via the admin API with the identical metadata shape the
real form sends — the actual UI form hit this project's email
rate-limit mid-test, unrelated to the code), confirmed the trigger set
`role`/`display_name` correctly, then exercised real operations as that
account — property creation, dashboard rendering, catalogue access —
identically to a real `pm` account.

**That verification caught a real, severe, pre-existing bug unrelated to
owner/pm entirely**: both the PM catalogue screen (`(app)/catalogue/page.tsx`)
and the **guest ordering page** (`order/[token]/page.tsx`) used
`select("*")` against `catalogue_items`. That table has had
`cost_price_cents` revoked from `anon`/`authenticated` since migration
0009 — requesting it via `"*"` throws a permission error instead of
omitting it, which silently emptied both pages of all 298 real catalogue
items. This means **guests could not actually browse the real catalogue
at all** before this fix, on `main`, independent of anything else this
session touched — same class of bug as the `host_consumables` gap found
earlier, just never triggered because prior testing always used explicit
column lists. Fixed by selecting an explicit column list on both pages;
verified live afterward that both show real items again.

## Next milestone (not a coding task)

Real vendor pilot for the consumables + readiness pipeline. Until the
depot dashboard exists, restock orders need hand-progressing via
`restock-order-runbook.md`. Vendor time-to-complete on the consumables
form is the number to capture from the pilot — it feeds directly into
the subscription pricing model.
