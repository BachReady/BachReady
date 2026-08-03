-- Photo review stops gating readiness: a fulfiller completing a
-- photo-required item now finishes it immediately on upload, same as a
-- non-photo item on "Mark done" — review happens after, as a check on
-- the record rather than a precondition for the property to clear.
--
-- Before: the with-check only let a fulfiller set done=true when the
-- item's checklist_template had requires_photo=false — a photo-required
-- item could only reach done=true through the PM's own "for all" policy
-- (i.e. via approval in reviewTask). That's the bottleneck being removed.
--
-- After: done=true is also allowed when the row being written already
-- carries a real upload (photo_status='uploaded' and photo_url set) —
-- exactly what uploadTaskPhoto now writes in the same update. The
-- self-approval guard is unchanged: a fulfiller still can never set
-- photo_status to approved/rejected or set reviewed_by themselves; only
-- the PM/admin review action can do that, and it no longer touches
-- `done` at all.

drop policy "Fulfillers can update task runs on their visits" on public.task_runs;

create policy "Fulfillers can update task runs on their visits"
  on public.task_runs for update
  using (
    exists (
      select 1 from public.visits v
      where v.booking_id = task_runs.booking_id
        and v.fulfiller_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.visits v
      where v.booking_id = task_runs.booking_id
        and v.fulfiller_id = auth.uid()
    )
    and photo_status in ('none', 'uploaded')
    and reviewed_by is null
    and (
      done = false
      or exists (
        select 1 from public.checklist_templates ct
        where ct.id = task_runs.checklist_template_id
          and ct.requires_photo = false
      )
      or (photo_status = 'uploaded' and photo_url is not null)
    )
  );

alter table public.task_runs
  add column photo_uploaded_at timestamptz;
