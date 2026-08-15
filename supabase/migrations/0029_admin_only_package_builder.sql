-- Packages move from PM-editable to admin-curated only: BachReady builds
-- every package centrally, guests buy them and PMs/hosts buy them as
-- gifts, nobody downstream edits contents. Two things follow from that:
--
-- 1. A package must go through a real draft -> published lifecycle, not
--    exist half-built and guest-visible the moment a row is inserted.
--    Today `createPackage` never sets a visibility flag, so a brand new
--    package with zero package_items is immediately live to guests —
--    the exact silent-failure shape flagged in review: an orderable
--    package that explodes into zero order_line_package_items at
--    checkout, with no error anywhere. `published` fixes this at the
--    schema layer, not just in the UI: a package can't be published with
--    no contents (guarded below), and losing its last item drops it back
--    out of publication automatically rather than sitting live-but-empty.
--
-- 2. `retired` already means something different (was live, withdrawn,
--    keep for order history) and stays exactly as-is. `published` is the
--    new, separate readiness axis — a package must be both `published`
--    and not `retired` to reach a guest. Conflating the two into one
--    flag would make "brand new, never launched" and "used to be sold,
--    pulled" indistinguishable, which matters for admin UI wording alone.
--
-- Both guard triggers are SECURITY DEFINER, matching this schema's
-- existing convention (explode_package_order_line, the readiness
-- auto-seed trigger) — the check must hold regardless of which
-- session's RLS view is doing the writing.

-- === packages: publish lifecycle + summary staleness tracking ===

alter table public.packages
  add column published boolean not null default false,
  add column contents_updated_at timestamptz not null default now(),
  add column summary_updated_at timestamptz not null default now();

-- Backfill: nothing today is both real and live (the only 3 rows that
-- exist are the retired starter packages), but backfill the general
-- case correctly anyway rather than relying on that being true forever —
-- any currently non-retired package keeps its current guest visibility.
update public.packages
set published = true
where retired = false;

-- `curator_note` (added, unused, migration 0028) becomes the real
-- guest-facing "what's included" summary — see item_labels retirement
-- below for why. Track when it last changed so the admin UI can warn
-- when contents have moved since the summary was last written.
create or replace function public.touch_package_summary_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.curator_note is distinct from old.curator_note then
    new.summary_updated_at := now();
  end if;
  return new;
end;
$$;

create trigger on_package_summary_change
  before update on public.packages
  for each row
  execute function public.touch_package_summary_updated_at();

-- === package_items: contents-changed tracking + publish guards ===

create or replace function public.touch_package_contents_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  affected_package_id uuid := coalesce(new.package_id, old.package_id);
begin
  update public.packages
  set contents_updated_at = now()
  where id = affected_package_id;
  return coalesce(new, old);
end;
$$;

create trigger on_package_items_change_touch_package
  after insert or update or delete on public.package_items
  for each row
  execute function public.touch_package_contents_updated_at();

-- A package cannot be (re)published with zero contents — checked on
-- every insert/update that sets published = true, not just at creation,
-- so this can't be bypassed by publishing first and adding items never.
create or replace function public.guard_package_publish_requires_contents()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.published = true and not exists (
    select 1 from public.package_items where package_id = new.id
  ) then
    raise exception 'Cannot publish package "%" with no items — add package_items first.', new.name;
  end if;
  return new;
end;
$$;

create trigger on_package_publish_guard
  before insert or update on public.packages
  for each row
  execute function public.guard_package_publish_requires_contents();

-- Losing a package's last item drops it back to draft automatically —
-- the state "published, zero items" must be unreachable, not just
-- guarded on the way in. This is deliberately a soft revert (no
-- exception), since removing the last item mid-edit is a normal admin
-- action, not an error.
create or replace function public.unpublish_package_if_empty()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.package_items where package_id = old.package_id) then
    update public.packages
    set published = false
    where id = old.package_id and published = true;
  end if;
  return old;
end;
$$;

create trigger on_package_item_delete_check_empty
  after delete on public.package_items
  for each row
  execute function public.unpublish_package_if_empty();

-- === item_labels retirement ===
--
-- item_labels (free-text chips, hand-typed, never linked to real
-- catalogue_items) is fully superseded by curator_note as the
-- guest-facing summary — a written sentence reads as curation, a chip
-- list of typed-by-hand words reads as an inventory guessing game. No
-- FK, no order-history reference, purely cosmetic display data, so this
-- is a real drop, not a soft-retire — same bar this schema already uses
-- (host_consumables.origin_story, migration 0028).

alter table public.packages
  drop column item_labels;

-- === RLS: admin-only writes, published gates guest visibility ===

drop policy "Anyone can view non-alcohol packages" on public.packages;

create policy "Anyone can view non-alcohol packages"
  on public.packages for select
  using (retired = false and published = true and contains_alcohol = false);

drop policy "PMs manage packages" on public.packages;

create policy "Admin manages packages"
  on public.packages for all
  to authenticated
  using (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
  )
  with check (
    exists (select 1 from public.accounts a where a.id = auth.uid() and a.role = 'admin')
    and contains_alcohol = false
  );

-- "Admin can view all packages" (0025) and "Vendor can view packages on
-- own assigned orders" (0025) are untouched — admin's existing
-- select-everything policy already covers unpublished/draft packages,
-- and it's now also admin's only *write* path since PMs lost theirs.
