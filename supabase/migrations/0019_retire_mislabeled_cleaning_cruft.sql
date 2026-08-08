-- Follow-up to the 0018 readiness cleanup: that migration only deleted
-- rows labeled 'inspection'/'security', so anything from the same Aug 2
-- pre-spec seeding that happened to be filed under 'cleaning' instead
-- slipped through. A full scan of checklist_templates/task_runs turned
-- up three more:
--
--   1. "Check for water damage" (Lakeside Villa, label='cleaning') —
--      the sibling of the 'inspection'-labeled duplicate 0018 already
--      retired. Same item text, same property, created 12 seconds
--      apart on 2026-08-02. This copy has real task_run history
--      including an uploaded photo; that photo was deleted from the
--      task-photos bucket separately (storage isn't touched by SQL).
--
--   2. "Doors locked" (Bungalow 10, label='cleaning') — the same
--      lock-check pattern already collapsed into readiness item 6
--      ("Property is locked on leaving") on every other property, just
--      filed under 'cleaning' here instead of 'security' so 0018's
--      label filter never caught it. Bungalow 10 already has the
--      equivalent readiness item from 0018 — nothing to migrate, just
--      remove the redundant duplicate.
--
--   3. "Toilet" (Lakeside Villa, label='cleaning') — one-word, not an
--      instruction, and never once snapshotted into a task_run in this
--      environment's history. Inert placeholder data.
--
-- Deleting by id, not by matching text/label, since item_text isn't
-- unique across properties and this is a one-time targeted cleanup, not
-- a pattern that should match anything created after this point.

delete from public.checklist_templates
where id in (
  'ada2d37d-eb9d-48f0-83a7-089d9dc161b3', -- Check for water damage (cleaning, Lakeside Villa)
  'a358e080-2d20-4f08-94b3-309482176da5', -- Doors locked (cleaning, Bungalow 10)
  '6c75beb7-04b9-4aca-b6a9-05377260325f'  -- Toilet (cleaning, Lakeside Villa)
);
