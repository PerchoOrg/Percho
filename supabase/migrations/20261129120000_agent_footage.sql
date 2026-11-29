-- ─── An agent's video in their Spotlight's film ───
--
-- Owner 2026-11-29: 「除了照片 我们可以支持agent上传视频形式吗」 → 「加视频支持」.
-- Agents could already upload video (Cloudflare Stream, phase426); the film
-- used only their photos.
--
-- A video enters the pipeline as a `poi_photos` row like any photo — its
-- middle frame is the still Tag & Filter and the narration read — with
-- `footage` saying which video it stands for. The plan gives such a shot the
-- `footage` engine, and the render worker cuts that shot from the video itself
-- (its steadiest few seconds, cropped to the canvas, silent) instead of
-- animating the still.

alter table public.poi_photos
  add column if not exists footage jsonb;

comment on column public.poi_photos.footage is
  'Set when the row stands for a video: {"cf_video_id": "...", "duration_s": n}. The image is its middle frame.';

alter table public.photo_clips
  drop constraint if exists photo_clips_engine_check;
alter table public.photo_clips
  add constraint photo_clips_engine_check
  check (engine in ('seedance', 'depthflow', 'kenburns', 'footage'));
