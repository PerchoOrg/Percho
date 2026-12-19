-- ─── communities.film_without_own_footage_at (phase1068) ────────────────
--
-- Owner 2026-12-19, on the ten boards parked in Need photos for want of
-- footage of the community itself: 「没有社区内容也上线 但是内部我们要标记
-- track」. A community with this set may have its film planned and put on
-- show with few or no shots of its own places (the plan's
-- `no_community_footage` stop stands aside for it), and is listed and tagged
-- on /review as waiting for that footage. Cleared by hand when the footage
-- comes and the film is made again. Internal only: nothing buyer-facing
-- reads it.
-- ─────────────────────────────────────────────────────────────────────

alter table public.communities add column film_without_own_footage_at timestamptz;
