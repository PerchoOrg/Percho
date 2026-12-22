-- ─── translations (phase1123) ─────────────────────────────────────────
--
-- Owner 2026-12-21: 「支持多种语言 中文 韩语 西班牙语等」, then 「做 所有语言都
-- 一起做」 off `/demos/languages-v1` — the buyer's app in Chinese, Korean,
-- Spanish and Vietnamese. The app's own words are in the app
-- (`packages/shared/src/lang-words/`); this table holds what the server
-- writes: the films' subtitles, and the free text on a place's pages.
--
-- One row per language and English original, found by the original's hash, so
-- a film cut again with the same words, or a line two cities share, is
-- translated once — and a line a person has corrected stays corrected.
--   kind    'film': `source` is a film's subtitles, a line each, and `value`
--           is [[first, last, text], …] — the subtitle lines, 0-based, that
--           the translated line stands for, so its time is theirs;
--           'line': `source` is one line of a page, `value` {"text": …}
--   model   what wrote it; 'person' once somebody has corrected it
--
-- Written by `scripts/admin/translate-app.ts`. Never a listing's own text:
-- the FMLS licence keeps it away from AI (§3.7).
--
-- RLS: enabled, NO policies — read with the service role by
-- `GET /api/mobile/lang/<lang>`.
-- ─────────────────────────────────────────────────────────────────────

create table public.translations (
  lang        text not null check (lang in ('zh', 'ko', 'es', 'vi')),
  source_sha  text not null check (source_sha ~ '^[0-9a-f]{64}$'),
  kind        text not null check (kind in ('film', 'line')),
  source      text not null,
  value       jsonb not null,
  model       text not null,
  created_at  timestamptz not null default now(),
  primary key (lang, source_sha)
);

alter table public.translations enable row level security;
