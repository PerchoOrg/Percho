-- ─── A share cut belongs to the film, not to an agent ───
--
-- Owner 2026-12-03, an hour after phase598: 「最后一页可以给二维码 不用加
-- agent名字」. The closing card no longer names who shared it, so every agent
-- shares the same file: one row per film.
--
-- `agent_id` is dropped. The table is an hour old and holds two test cuts,
-- both remade from the film; nothing is lost. `card` now holds the cut's
-- design version, so a redesign asks for every cut again.
delete from public.share_cuts;

alter table public.share_cuts drop column if exists agent_id;

alter table public.share_cuts
  add constraint share_cuts_film_uid_key unique (film_uid);

comment on table public.share_cuts is
  'A film re-cut for sharing as a file: mark + closing card, one per film. Service role only.';
