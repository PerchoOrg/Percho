-- ─── A re-cut that changes only the sound keeps the film's picture ───
--
-- Owner 2026-12-25: 「160」, on a plan to give films on show other music with
-- the picture left as it is. Joining the clips again does not do that: a clip
-- is one file per photo and engine, shared by every film with that photo, and
-- 412 of 458 films on show have a clip rendered again since they were made.
--
-- `picture_from` is the Stream uid of the cut whose picture this one takes: the
-- mirror of `audio_from` (20261203150000). Null: the clips are joined, as
-- before. A picture that cannot be fetched, or is not as long as the shots say,
-- fails the assembly, and the film on show stays.
alter table public.tour_assemblies
  add column if not exists picture_from text;
alter table public.city_tour_assemblies
  add column if not exists picture_from text;

comment on column public.tour_assemblies.picture_from is
  'Stream uid of the cut whose picture this sound-only re-cut keeps. Null: join the clips as usual.';
comment on column public.city_tour_assemblies.picture_from is
  'Stream uid of the cut whose picture this sound-only re-cut keeps. Null: join the clips as usual.';
