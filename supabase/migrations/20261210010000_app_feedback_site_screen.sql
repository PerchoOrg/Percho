-- ─── app_feedback: messages from the website (phase869) ───────────────
--
-- Owner 2026-12-09, on /builders: 「talk to us没有用」 — the button was a
-- mailto: link, which does nothing on a computer with no mail app set up.
-- The page now has a form, and its message is stored and emailed exactly as
-- the app's feedback is (`app_feedback_notify()`, /admin/feedback). `site`
-- is the screen such a message comes from.
-- ─────────────────────────────────────────────────────────────────────

alter table public.app_feedback drop constraint app_feedback_screen_check;
alter table public.app_feedback
  add constraint app_feedback_screen_check
  check (screen in ('you', 'community', 'city', 'site'));
