-- ─── The part of a photo a clip must keep on screen ───
--
-- Owner 2026-12-03: 「视频里渲染的照片丢失了主体部分 比如只播放一侧却丢了中间的
-- 门和字 用户就不知道是什么了」. The tour canvas shows under half of a landscape
-- photo's width, and a community clip was framed about the photo's centre
-- whatever was in it. He asked for both ends of the fix at once: a model finds
-- the subject, and a person can redraw it on the photo.
--
-- `subject_box` is [x, y, w, h], normalized to the ORIGINAL file
-- (`storage_path`), top-left origin. The render worker hands it to
-- generate.py, which keeps it inside the frame for the whole clip.
--
-- `subject_box_source` says who drew it. A model never overwrites a person's
-- box ('manual'), and a photo from an FMLS listing is never sent to a model at
-- all — those get a box by hand or not at all.
--
-- Written by the service role only (the tour pipeline, and the box route after
-- it has checked the caller); no policy changes.
alter table public.poi_photos
  add column if not exists subject_box jsonb,
  add column if not exists subject_box_source text,
  add column if not exists subject_box_by uuid references public.agents (id) on delete set null,
  add column if not exists subject_box_at timestamptz;

alter table public.poi_photos
  add constraint poi_photos_subject_box_shape
    check (subject_box is null or (jsonb_typeof(subject_box) = 'array' and jsonb_array_length(subject_box) = 4)),
  add constraint poi_photos_subject_box_source
    check (subject_box_source is null or subject_box_source in ('ai', 'manual'));

comment on column public.poi_photos.subject_box is
  '[x, y, w, h] normalized to the original file: what a clip of this photo must keep on screen.';
comment on column public.poi_photos.subject_box_source is
  'ai (found by a model) or manual (drawn by a person; never overwritten by a model).';

-- ─── A clip whose films should be cut again once it is rendered ───
--
-- The box route requeues the photo's local clips and cannot wait the minute a
-- render takes. The render worker reads this when the clip turns ready, queues
-- a re-assembly of each film on show that uses the photo, and clears it.
alter table public.photo_clips
  add column if not exists recut_on_ready boolean not null default false;

comment on column public.photo_clips.recut_on_ready is
  'Set with status=pending by the subject-box route: the worker re-assembles the films using this photo when the clip is ready, then clears it.';
