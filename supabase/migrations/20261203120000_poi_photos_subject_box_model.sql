-- ─── Which model found a photo's subject box ───
--
-- The tag call (flash-lite, every candidate photo) answers with a box for
-- free; the photos that make a film's cut are asked again by a stronger model
-- (owner 2026-12-03: 「按照你说的来做」 — cheap model tags, strong model finds the
-- subject of the photos in the cut). `generate` has to tell the two apart to
-- know which photos still owe the stronger answer.
--
-- Null for a box a person drew, and for boxes found before this column.
alter table public.poi_photos
  add column if not exists subject_box_model text;

comment on column public.poi_photos.subject_box_model is
  'The model that answered subject_box (null: a person, or before phase608). generate asks the strong model for cut photos it has not answered.';
