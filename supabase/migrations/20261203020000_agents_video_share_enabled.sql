-- ─── Sharing a film as a video file is switched on per agent ───
--
-- Owner 2026-12-03, after Vivian could not post a film to Instagram or
-- Rednote with only a link: 「video需要下载这个属于收费项目 可以给我和vivian
-- 权限」. Sharing the link stays open to everyone; handing over the film's
-- MP4 is to be a paid feature.
--
-- `agents.video_share_enabled`: this agent's share sheet offers "Share
-- video". Off for everyone until set by hand (billing is not live); the
-- super admin starts with it.
alter table public.agents
  add column if not exists video_share_enabled boolean not null default false;

comment on column public.agents.video_share_enabled is
  'May share a film as a video file (to be a paid feature). Set by hand.';

update public.agents set video_share_enabled = true where super_admin;
