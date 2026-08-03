-- Security is a compliance check (doors locked, alarm set), not a
-- presentation check — it shouldn't gate on a photo by default. The
-- schema default was already requires_photo=false (see 0001); this
-- corrects the two demo properties where a security item had been
-- flipped on, and relocates that photo requirement onto each
-- property's inspection item instead, since that's where presentation
-- evidence belongs per the visits rework spec (§6). The UI toggle for
-- security is de-emphasised now but not removed — a PM can still
-- override per item.

update public.checklist_templates
set requires_photo = false
where label = 'security' and requires_photo = true;

update public.checklist_templates
set requires_photo = true
where label = 'inspection'
  and item_text = 'Kitchen clean and presented'
  and property_id = '4ca2e67f-c403-4c88-a810-504723b0a3d8';

update public.checklist_templates
set requires_photo = true
where label = 'inspection'
  and item_text = 'Check for water damage'
  and property_id = '52ba480c-23a8-4560-9991-70bb50a1caeb';
