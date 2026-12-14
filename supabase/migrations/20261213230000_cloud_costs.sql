-- ─── cloud_costs (phase1041) ──────────────────────────────────────────
--
-- Owner 2026-12-13: 「我需要dashboard看所有的ai花费 google这两天账单都300多了」.
-- The Mac's ledgers (phase1038's `spend_daily`) miss what Google bills apart
-- from tokens — grounded-search queries, text to speech — and every call
-- made off the Mac. Google has no API for actual cost short of a BigQuery
-- export, which is switched on in the Console only. What it does have:
-- a budget can publish its spend so far this month to Pub/Sub, several
-- times a day.
--
-- So three budgets on billing account 01C53B-C9A9E8-79E6D1, created
-- 2026-12-13 with gcloud, named "Percho dashboard · …", $100,000 each with no
-- threshold (they alert nobody), credits excluded (gross cost — what was
-- used, whatever paid for it):
--   gemini-api   project gen-lang-client-0182399978 ("Percho", Gemini API)
--   google-maps  project vicinity-498910 ("Percho", Maps Platform)
--   all-google   the whole billing account
-- They publish to topic `percho-billing-costs`; `scripts/admin/mac-report.ts`
-- pulls subscription `percho-billing-costs-mac` every five minutes and writes
-- one row per message here.
--
-- RLS: enabled with NO policies, as `spend_daily` — service role only.
-- ─────────────────────────────────────────────────────────────────────

create table public.cloud_costs (
  id            bigint generated always as identity primary key,
  budget        text not null check (budget in ('gemini-api', 'google-maps', 'all-google')),
  -- Gross cost from the start of the billing month to when Google published it.
  cost_mtd      numeric(12, 2) not null,
  currency      text not null default 'USD',
  -- First day of the month the figure covers (Pacific — Google's billing day).
  period_start  date not null,
  published_at  timestamptz not null,
  unique (budget, published_at)
);

create index cloud_costs_published_idx on public.cloud_costs (published_at desc);

alter table public.cloud_costs enable row level security;
