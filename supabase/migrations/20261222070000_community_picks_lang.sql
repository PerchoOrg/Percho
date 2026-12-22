-- The language a list's client reads it in (phase1135): the agent chooses it
-- when they send picks (owner, 2026-12-22: 「发送picks的时候agent选择语言」).
-- Every list made before is English, as it was sent.
alter table public.community_picks
  add column lang text not null default 'en'
    check (lang in ('en', 'zh', 'ko', 'es', 'vi'));
