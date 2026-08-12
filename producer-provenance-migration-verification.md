# Migration 0028 (producer provenance) — apply + verify

Same shape as every migration so far: paste
`supabase/migrations/0028_producer_provenance.sql` into the SQL editor and
run it. This file is the exact anon-session proof to run afterward —
don't skip it, the grant-vs-RLS gotcha in this codebase (0009/0023/0024/
0025) has bitten real pages before with no error surfaced anywhere
obvious.

You'll need `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `.env.local` — that publishable
key *is* the anon key, so a plain `curl` with it is a real anon session,
same trust level as a guest's browser.

```bash
export SUPABASE_URL="<NEXT_PUBLIC_SUPABASE_URL>"
export ANON_KEY="<NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY>"
```

## 1. catalogue_items.producer_id / claim readable by anon

```bash
curl -s "$SUPABASE_URL/rest/v1/catalogue_items?select=id,name,producer_id,claim&limit=3" \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
```

**Pass**: HTTP 200, a JSON array of up to 3 items, each object has
`producer_id` and `claim` keys present (both `null` is expected and fine
— nothing's backfilled onto these columns yet, this is only checking the
columns are *reachable*, not populated).

**Fail**: a JSON error body like
`{"code":"42501","message":"permission denied for table catalogue_items"}`.
If you see that, the `grant select (producer_id, claim) ...` statement in
0028 either didn't run or the column names don't match — re-check the
migration ran to completion (the whole file, not partially).

## 2. producers table: anon can read

Insert one throwaway row first (service role, SQL editor — RLS doesn't
gate the SQL editor):

```sql
insert into producers (name, place, story)
values ('Test Producer — delete me', 'Test Place', 'Test story')
returning id;
```

Then, as anon:

```bash
curl -s "$SUPABASE_URL/rest/v1/producers?select=*&name=eq.Test%20Producer%20%E2%80%94%20delete%20me" \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
```

**Pass**: HTTP 200, a JSON array with exactly that one row, full columns
(`id, name, place, story, verified_at, created_at`) all visible.

**Fail — two different failure shapes to tell apart**:
- `[]` (empty array, HTTP 200) with the row confirmed still present via
  the service role — means the RLS policy isn't matching (check the
  policy's `using (true)` actually got created, or that RLS is even
  enabled on the table).
- A `42501 permission denied` error — means the `grant select on
  producers to anon` didn't take, RLS policy is irrelevant if the role
  can't touch the table at all.

## 3. producers table: anon cannot write

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$SUPABASE_URL/rest/v1/producers" \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"Should Not Insert","place":"Nowhere"}'
```

**Pass**: HTTP 401 or 403, with a `permission denied for table producers`
message — the `revoke all ... grant select` in 0028 means anon has no
INSERT privilege on the table at all, so this should fail at the grant
check, before RLS is even evaluated.

**Fail**: HTTP 201 (it inserted) — if this happens, stop and don't
proceed with real data; it means the revoke didn't apply. Clean up the
inserted row via service role if this happens.

## 4. Clean up the throwaway producer

```sql
delete from producers where name = 'Test Producer — delete me';
```

## Optional: authenticated (PM) can read producer_id/claim too

Same shape as check 1, but with a real PM session's access token instead
of the anon key (whatever you already use for the PM-session proofs from
earlier migrations). Not strictly required — the grant statement covers
`anon, authenticated` in one line, so if check 1 passes the authenticated
grant took too — but worth a spot-check if you want the same live-session
rigor as the retired-flag and alcohol-flag proofs.

## What's NOT included here (deliberately)

- **No content**: `producers.csv` is a header-only starter file — no real
  producer data exists yet. `catalogue_items.csv` is untouched, so no
  item points at a producer yet either. Populating both with real,
  gazetteer-verified places is a separate content pass, not part of this
  migration.
- **host_consumables.csv** in the repo has already had its `origin_story`
  column stripped to match the dropped DB column — re-importing it after
  0028 runs is safe as-is.
