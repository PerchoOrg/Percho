-- ─── community_requests.notified_at (phase627) ────────────────────────
--
-- Owner, 2026-12-03: a requester is emailed when the community they asked
-- for has a film, with a link to it. `notified_at` is when that email was
-- claimed for sending — set before the send and cleared if the send fails,
-- so a request is written to once (`scripts/admin/notify-community-requests.ts`).
-- ─────────────────────────────────────────────────────────────────────

alter table public.community_requests
  add column notified_at timestamptz;
