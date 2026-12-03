-- ─── A re-cut that changes only the picture keeps the film's sound ───
--
-- Owner 2026-12-03, asked whether a re-framing could cost nothing at all:
-- 「对用旧的音轨就好」. When a re-cut removes no shot, every clip is as long as
-- it was and the film is the same length to the frame — so its narration and
-- music can be the previous cut's, untouched: no voice model, no new take.
--
-- `audio_from` is the Stream uid of the cut whose sound track this one takes.
-- Null: the assembly voices and mixes its own, as before. The worker falls
-- back to that too when the old film cannot be fetched or is not the same
-- length.
alter table public.tour_assemblies
  add column if not exists audio_from text;
alter table public.city_tour_assemblies
  add column if not exists audio_from text;

comment on column public.tour_assemblies.audio_from is
  'Stream uid of the cut whose sound track this picture-only re-cut keeps. Null: voice and mix as usual.';
comment on column public.city_tour_assemblies.audio_from is
  'Stream uid of the cut whose sound track this picture-only re-cut keeps. Null: voice and mix as usual.';
