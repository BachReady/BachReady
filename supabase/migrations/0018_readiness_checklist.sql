-- The BachReady readiness checklist: six fixed, photo-required items
-- that replace the old freeform "inspection" category, with "security"
-- folded in rather than kept alongside it.
--
-- Every existing inspection/security row across all four properties is
-- placeholder/test data predating this spec (freeform, non-standardized
-- text — "Toilet", "Spa Chemical Level", "Check for water damage" —
-- none of it matching a defined standard). Security specifically is
-- checked and found to be doing the same physical check as the new
-- item 6 ("Doors locked" / "All doors locked" is the same action as
-- "Property is locked on leaving") with no distinct security asset
-- (alarm, safe) ever actually represented as a checklist item, so it's
-- collapsed rather than kept as a seventh/eighth item. There's no real
-- booking history to preserve (24 task_runs total, all from this
-- session's own testing), so replacing the definitions outright is
-- safe here in a way it would not be once there are real customers.
--
-- is_custom/added_by is the liability boundary from the photo/security
-- rework: BachReady's six items are BachReady's defined scope; anything
-- a PM adds is their own request, and that has to be enforceable at the
-- data layer (RLS below), not just a visual grouping in the editor.
--
-- gates_on_consumables marks the one item (host cupboard secure) that
-- can't be completed until the visit's consumables checklist has been
-- submitted — see the task_runs policy update below.

alter table public.checklist_templates
  add column is_custom boolean not null default false,
  add column added_by uuid references public.accounts (id) on delete set null,
  add column gates_on_consumables boolean not null default false;

delete from public.checklist_templates where label in ('inspection', 'security');

do $$
declare
  existing_check text;
begin
  select conname into existing_check
  from pg_constraint
  where conrelid = 'public.checklist_templates'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%label%';

  if existing_check is not null then
    execute format('alter table public.checklist_templates drop constraint %I', existing_check);
  end if;
end $$;

alter table public.checklist_templates
  add constraint checklist_templates_label_check
  check (label in ('cleaning', 'readiness'));

insert into public.checklist_templates
  (property_id, label, item_text, requires_photo, sort_order, is_custom, gates_on_consumables)
select p.id, 'readiness', item.item_text, true, item.sort_order, false, item.gates
from public.properties p
cross join (
  values
    ('Kitchen is stocked and well presented', 0, false),
    ('Lounge is clean, vacuumed, couches beautifully set', 1, false),
    ('Beds are made — pillows, throw, cushions placed', 2, false),
    ('Bathroom is spotless, toiletries stocked', 3, false),
    ('Host cupboard is secure, consumables checked and ordered', 4, true),
    ('Property is locked on leaving, ready for guests', 5, false)
) as item(item_text, sort_order, gates);

-- === PM checklist-template access: split by operation ===
--
-- The original single "for all" policy let a PM edit or delete any row
-- on their own property, including the six BachReady defaults. Split
-- into per-command policies so select/insert stay broad but
-- update/delete are scoped to is_custom=true — a PM can manage their
-- own additions freely but can't rewrite or remove BachReady's items.

drop policy "PMs manage checklist templates on own properties" on public.checklist_templates;

create policy "PMs view checklist templates on own properties"
  on public.checklist_templates for select
  using (
    exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id and p.account_id = auth.uid()
    )
  );

-- Insert: cleaning items are unrestricted, as always. A readiness item
-- can only be inserted as a PM's own custom addition — is_custom=false
-- readiness rows only ever come from the BachReady seed (this
-- migration, or a future admin tool), never from the PM-facing editor.
create policy "PMs add checklist items on own properties"
  on public.checklist_templates for insert
  with check (
    exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id and p.account_id = auth.uid()
    )
    and (label <> 'readiness' or (is_custom = true and added_by = auth.uid()))
  );

-- Update/delete: locked only for the BachReady defaults
-- (label='readiness' and is_custom=false). Everything else — cleaning
-- items (which predate this distinction and are all is_custom=false by
-- column default) and PM-added readiness items — stays fully editable,
-- so this migration doesn't silently freeze the existing cleaning
-- checklist editor.
create policy "PMs update editable checklist items on own properties"
  on public.checklist_templates for update
  using (
    not (label = 'readiness' and is_custom = false)
    and exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id and p.account_id = auth.uid()
    )
  )
  with check (
    not (label = 'readiness' and is_custom = false)
    and exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id and p.account_id = auth.uid()
    )
  );

create policy "PMs delete editable checklist items on own properties"
  on public.checklist_templates for delete
  using (
    not (label = 'readiness' and is_custom = false)
    and exists (
      select 1 from public.properties p
      where p.id = checklist_templates.property_id and p.account_id = auth.uid()
    )
  );

create policy "Admin manages all checklist templates"
  on public.checklist_templates for all
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  );

-- === section notes / acknowledgements: same label narrowing ===
-- No existing rows use inspection/security (checked live data first —
-- only 'cleaning' rows exist), so this is a pure constraint change.

alter table public.property_section_notes drop constraint property_section_notes_label_check;
alter table public.property_section_notes
  add constraint property_section_notes_label_check
  check (label in ('cleaning', 'readiness'));

alter table public.visit_section_acknowledgements drop constraint visit_section_acknowledgements_label_check;
alter table public.visit_section_acknowledgements
  add constraint visit_section_acknowledgements_label_check
  check (label in ('cleaning', 'readiness'));

-- === regenerate task_runs for pending visits ===
-- The delete above cascaded away task_runs for any pending visit's old
-- inspection/security items; reseed from the new readiness items so
-- pending visits stay actionable.

insert into public.task_runs (booking_id, checklist_template_id)
select v.booking_id, ct.id
from public.visits v
join public.checklist_templates ct
  on ct.property_id = v.property_id and ct.label = 'readiness'
where v.status = 'pending' and v.booking_id is not null;

-- === task_runs gate: readiness item 5 requires a submitted consumables check ===
--
-- Same pattern as migration 0015's non-blocking photo change: extend
-- the fulfiller's own WITH CHECK rather than add app code, so no future
-- caller can accidentally mark this item done without the dependency
-- actually being satisfied.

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
    and (
      done = false
      or not exists (
        select 1 from public.checklist_templates ct
        where ct.id = task_runs.checklist_template_id
          and ct.gates_on_consumables = true
      )
      or exists (
        select 1 from public.visits v
        join public.consumable_checks cc on cc.visit_id = v.id
        where v.booking_id = task_runs.booking_id
      )
    )
  );
