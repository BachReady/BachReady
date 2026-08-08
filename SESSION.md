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

All committed: `e79e864`, `a4a2040`.

## Deliberately not done

- **"Spa Chemical Level"** (cleaning, Bungalow 10) — still live,
  untouched. Circumstantial signals point to pre-spec placeholder data
  (no spa referenced anywhere in the property's actual access info,
  phrased as a raw reading rather than an instruction, born in the
  same Aug 2 seeding burst as the confirmed cruft), but that's not
  confirmation. Needs a real check on whether Bungalow 10 actually has
  a spa before deciding.
- **Admin depot dashboard for restock orders** — scoped out as a
  deliberate fast-follow, not needed to run the pilot. Guest orders
  have a packing dashboard; restock orders don't yet, hence the
  runbook.

## Next milestone (not a coding task)

Real vendor pilot for the consumables + readiness pipeline. Until the
depot dashboard exists, restock orders need hand-progressing via
`restock-order-runbook.md`. Vendor time-to-complete on the consumables
form is the number to capture from the pilot — it feeds directly into
the subscription pricing model.
