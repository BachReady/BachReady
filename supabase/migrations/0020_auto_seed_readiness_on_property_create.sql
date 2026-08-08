-- Closes a real gap found while investigating Mountain Lodge's missing
-- cleaning checklist: createProperty has never seeded anything on a new
-- property, and migration 0018's six-item readiness seed was a one-time
-- backfill against the four properties that existed at the time, not an
-- ongoing mechanism. Every property created since 0018 would have
-- shipped with zero readiness items and no route to get them — the same
-- gap Mountain Lodge happened to have for an unrelated reason (it
-- predates 0018 entirely and turned out to be unused demo data, not a
-- live property).
--
-- This has to be a trigger, not app code in createProperty: the 0018
-- RLS policy only allows a PM's own session to insert readiness rows as
-- is_custom=true (their own additions) — a PM can never insert the
-- is_custom=false BachReady defaults directly, which is the whole point
-- of that boundary. Migration 0018's seed only worked because it ran
-- with superuser privileges in the SQL editor. A SECURITY DEFINER
-- trigger reproduces that same elevated-privilege path automatically on
-- every future insert, the same reasoning already used for package
-- explosion (0007), stock decrement (0009), and restock order
-- generation (0017) — every code path that creates a property gets a
-- correctly seeded readiness checklist with no helper to remember to
-- call.
--
-- Deliberately does not seed a starter cleaning checklist: unlike
-- readiness, there's no BachReady-defined cleaning standard — every
-- existing property's cleaning checklist is genuinely bespoke PM
-- content with no common template, and inventing one here would be
-- adding scope the spec never called for.

create or replace function public.seed_readiness_checklist_for_property()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.checklist_templates
    (property_id, label, item_text, requires_photo, sort_order, is_custom, gates_on_consumables)
  values
    (new.id, 'readiness', 'Kitchen is stocked and well presented', true, 0, false, false),
    (new.id, 'readiness', 'Lounge is clean, vacuumed, couches beautifully set', true, 1, false, false),
    (new.id, 'readiness', 'Beds are made — pillows, throw, cushions placed', true, 2, false, false),
    (new.id, 'readiness', 'Bathroom is spotless, toiletries stocked', true, 3, false, false),
    (new.id, 'readiness', 'Host cupboard is secure, consumables checked and ordered', true, 4, false, true),
    (new.id, 'readiness', 'Property is locked on leaving, ready for guests', true, 5, false, false);
  return new;
end;
$$;

create trigger on_property_insert_seed_readiness
  after insert on public.properties
  for each row execute function public.seed_readiness_checklist_for_property();
