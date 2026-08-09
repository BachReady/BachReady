-- Closes out the cruft-retirement pass started in 0019: "Spa Chemical
-- Level" (cleaning, Bungalow 10, id ff66c159-e590-4beb-b429-e71ad34274fb)
-- was deliberately held back pending a real check on whether Bungalow 10
-- actually has a spa. Confirmed: Bungalow 10 was a test property, not a
-- real listing, so the item is pre-spec placeholder data like the rest of
-- 0019's batch, not a real checklist item needing rephrasing.
--
-- Its one task_run (8b2f6547-8e8f-4a83-87d6-38c638c59bd6) has
-- photo_url=null / photo_status='none' — no uploaded photo, so no
-- storage object to clean up before this delete (unlike the water-damage
-- duplicate in 0019, which did have one).

delete from public.checklist_templates
where id = 'ff66c159-e590-4beb-b429-e71ad34274fb'; -- Spa Chemical Level (cleaning, Bungalow 10)
