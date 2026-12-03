-- ─── What a photo's subject box is a box OF ───
--
-- phase600 held every box on screen and panned across any that was wider than
-- the frame. Measured on the 52 live community films that made 30% of all
-- clips pans, and only 13 of those 404 were signs: a model boxes a whole
-- building or playground edge to edge. Owner 2026-12-03: the words and the
-- doorway must be whole; a building, a pool or a playground is aimed at and
-- may lose its edges.
--
--   text   a sign, or the name on a building or gate — panned when too wide
--   place  anything else — never panned
--
-- Null for a box a person drew (always shown whole) and for "no subject".
alter table public.poi_photos
  add column if not exists subject_box_kind text;

alter table public.poi_photos
  add constraint poi_photos_subject_box_kind
    check (subject_box_kind is null or subject_box_kind in ('text', 'place'));

comment on column public.poi_photos.subject_box_kind is
  'text (sign / name lettering: panned across when wider than the frame) or place (aimed at, never panned). Null for a manual box.';
