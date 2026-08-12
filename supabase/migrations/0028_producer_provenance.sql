-- Structured producer provenance, replacing free-text origin_story for
-- catalogue_items. One prose field meant every producer entry was written
-- differently and "place" could never be reliably pulled back out of it.
--
-- All nullable on the catalogue_items side (producer_id, claim): plenty of
-- items — rice, toilet paper — have no named producer story, and forcing
-- one invites invented provenance. origin_story itself stays on
-- catalogue_items for now (nothing has been migrated onto the new columns
-- yet) and gets dropped in a later migration once nothing reads it.
--
-- host_consumables never gets a producer_id — it was never the kind of
-- named-producer content catalogue_items is — so its origin_story just
-- drops outright below, in this same migration, rather than carrying a
-- second parallel provenance model that nothing populates.
--
-- packages gets curator_note instead of a producer link, deliberately
-- named differently: a package is BachReady's own curation of several
-- items, not one producer's claim.

-- === producers ===

create table public.producers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  place text not null,
  story text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.producers enable row level security;

-- Brand new table: no default privilege on it yet for anon/authenticated,
-- but revoke explicitly first anyway so this doesn't silently depend on
-- whatever the project's default privileges happen to be. Writes are
-- service-role (CSV importer) only — same posture as `retired` and
-- cost_price_cents elsewhere: curation control, not secrecy, but still
-- nothing a session client can touch.
revoke all on public.producers from anon, authenticated;
grant select on public.producers to anon, authenticated;

-- Storefront is public — a guest browsing the catalogue reads producer
-- name/place/story the same as any other catalogue content, no auth
-- required. No insert/update/delete policy exists at all, so those stay
-- denied under RLS regardless of the grant above.
create policy "Anyone can view producers"
  on public.producers for select
  using (true);

-- === catalogue_items: producer_id + claim ===

alter table public.catalogue_items
  add column producer_id uuid references public.producers(id),
  add column claim text check (char_length(claim) <= 90);

-- catalogue_items has been column-locked since migration 0009 (revoke-all
-- then explicit re-grant) — new columns are NOT included in that grant
-- automatically and need their own explicit grant here, or they read/write
-- as a permission error at runtime rather than a migration-time failure.
grant select (producer_id, claim) on public.catalogue_items to anon, authenticated;
grant insert (producer_id, claim) on public.catalogue_items to authenticated;
grant update (producer_id, claim) on public.catalogue_items to authenticated;

-- No RLS policy change needed on catalogue_items itself — these are just
-- two more columns on a row already covered by the existing
-- retired/alcohol-flag select policy from migration 0023.

-- === packages: curator_note ===
--
-- packages has never been column-locked (still on the table's original
-- default grant — confirmed live by every guest/PM read using
-- `select("*")` against it today), so a plain ADD COLUMN is picked up by
-- anon/authenticated automatically. No grant statement needed here.

alter table public.packages
  add column curator_note text;

-- === host_consumables: drop origin_story ===
--
-- Never had a producer concept and was never going to get one — this was
-- carrying free-text prose with no structured place, and 45 of 66 rows
-- had it blank anyway. Dropping the column also drops its 0023 column
-- grant automatically; nothing else to revoke here.

alter table public.host_consumables
  drop column origin_story;
