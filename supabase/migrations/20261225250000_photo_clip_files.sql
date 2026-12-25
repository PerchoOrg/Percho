-- photo_clip_files — the files a photo's clips were rendered to, kept by what
-- they were rendered from (phase1311).
--
-- `photo_clips` is one row per photo and engine, shared by every film that
-- shows the photo, and its file was one too: whichever film rendered last
-- wrote over it. Films share photographs — a school, a grocery, a town's
-- aerial; one photo is in 37 films — and each film times its shots to its own
-- lines. Counted on 2026-12-25: 1,821 of the 8,648 photos on show are in more
-- than one film, 3,601 of the 14,308 shots stood on a row since rendered for
-- another film, and 537 of the 610 films would have come out changed if cut
-- again. Owner, of the plan: 「片段按片子各存各的」.
--
-- The row stays what it is — the one place a render is asked for and waited
-- on, which a dozen readers count on. What changes is the file: the worker
-- writes each render to a path named by its render key and lists it here, so
-- another length or move of the same photo is another file and nothing is
-- written over. An assembly plays, for each shot, the file of the shot's own
-- engine, move and length (`scripts/render-worker/clip_files.py`); `generate`
-- turns a row back to a kept file instead of rendering it again
-- (`apps/web/lib/poi/clip-files.ts`).
--
-- Local engines only (Ken Burns, DepthFlow, an agent's footage). A paid
-- Seedance clip has no length of ours in it, is made once and is played by
-- every film: it is not listed here.
--
-- Additive: no column of `photo_clips` changes and no row is rewritten. The
-- files there were before this are listed once, after every worker runs the
-- code that no longer writes over them (`scripts/admin/keep-clip-files.ts`).
--
-- Service-role only, like film_boards: RLS on, no policies.

create table public.photo_clip_files (
  photo_id     uuid not null references public.poi_photos(id) on delete cascade,
  engine       text not null check (engine in ('depthflow', 'kenburns', 'footage')),
  -- `photo_clips.render_key` of the render: canvas, engine, move, length, the
  -- photo's version and its subject box.
  render_key   text not null,
  -- Inside the `clip-renders` bucket.
  storage_path text not null,
  made_at      timestamptz not null default now(),
  primary key (photo_id, engine, render_key)
);

alter table public.photo_clip_files enable row level security;
