-- ─── film_targets: one list, counted (phase1304) ──────────────────────
--
-- Owner 2026-12-25, of film targets chosen list by list, by hand:
-- 「要按照fmls的覆盖率」. The table was three lists, each written whole on his
-- word (phase729, 1230, 1233). It is now one: every community that sells
-- five homes a year and is one place, and every city the feed files sales
-- under, in the order of what it sells. `scripts/admin/build-film-targets.ts`
-- counts it again whenever the sales are read again, by one upsert; no row is
-- deleted.
--
--   share         of a year's FMLS sold volume: a community's by the mean of
--                 the last three years, a city's by the last twelve months.
--                 What Percho covers is the sum over the targets with a film.
--   overall_rank  among every target of its kind, by that volume. Null once
--                 the list no longer holds the row (under five sales a year,
--                 a name counted into another): no queue offers it, and it
--                 keeps its share for the film it may have.
--   row_id        community only: the Percho row the queues settle on for it
--                 (pinned, of its own name near its sales — `settleRow`).
--                 `community_id` is still the first row of that name, as
--                 written when the row was listed; the plan step reads it.
--   counted_at    when these were last counted; null until the first count.
--
-- `phase` and `rank` stay as what a row was first listed as (1, 2, 3: the
-- lists made by hand; 4: found by the count since). Nothing reads them to
-- choose what is next; a job's plist may still keep it to some lists.
--
-- The index is what the count's upsert goes by. No two rows share a kind,
-- name and county today (read 2026-12-25: 2,748 rows).
--
-- RLS: as before — enabled, no policies, the service role behind /admin.
-- ─────────────────────────────────────────────────────────────────────

alter table public.film_targets
  add column share numeric,
  add column overall_rank integer check (overall_rank is null or overall_rank >= 1),
  add column row_id uuid references public.communities(id) on delete set null,
  add column counted_at timestamptz;

create unique index film_targets_one_per_place
  on public.film_targets (kind, fmls_key, county);
