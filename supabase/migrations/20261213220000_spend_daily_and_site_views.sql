-- ─── spend_daily + site_views (phase1038) ────────────────────────────
--
-- Owner 2026-12-13, on the admin Dashboard review: 「全做」. Two things the
-- Dashboard could not show because nothing in the database held them.
--
-- spend_daily   what the pipeline's paid calls cost, per Eastern day, per
--               provider and item. The ledgers are JSONL files on the Mac
--               (`~/.config/percho/{anthropic,gemini,places}-ledger.jsonl`,
--               written by `lib/ai/claude.ts`, `lib/ai/gemini.ts`,
--               `lib/poi/google-places.ts`); `scripts/admin/mac-report.ts`
--               adds them up every five minutes and upserts the last 35
--               days here. List prices, before any free monthly allowance —
--               the providers' bills stay the truth. Seedance is not here:
--               its cost is on `photo_clips.cost_usd` already.
-- site_views    one row per page shown on percho.co (not /admin, /review,
--               /api), sent by the page itself after it loads. No IP, no
--               user agent, no cookie: `visit` is a random id the browser
--               tab keeps for its session only, so visits can be counted
--               and nobody followed. The privacy page has said since
--               phase811 that page views are counted; nothing did until now.
--
-- RLS: both enabled with NO policies, as `link_clicks` and `host_*` — only
-- the service role writes and reads.
-- ─────────────────────────────────────────────────────────────────────

create table public.spend_daily (
  day         date        not null,
  provider    text        not null check (provider in ('gemini', 'claude', 'google-maps')),
  item        text        not null check (char_length(item) <= 120),
  calls       integer     not null default 0,
  failed      integer     not null default 0,
  -- Calls on a model or method with no list price in `lib/ai/prices.ts`.
  unpriced    integer     not null default 0,
  usd         numeric(12, 4) not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (day, provider, item)
);

alter table public.spend_daily enable row level security;

create table public.site_views (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  path      text not null check (path ~ '^/' and char_length(path) <= 200),
  visit     text check (visit ~ '^[a-z0-9]{8,32}$'),
  -- The referring site's host only, never its path.
  referrer  text check (char_length(referrer) <= 100),
  -- `?s=` on the address, as on `percho.co/app` links.
  source    text check (source ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  phone     boolean not null default false
);

create index site_views_at_idx on public.site_views (at desc);

alter table public.site_views enable row level security;
