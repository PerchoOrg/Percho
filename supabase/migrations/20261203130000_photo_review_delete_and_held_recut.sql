-- ─── Deleting a photo in review, and a re-cut that waits for its clips ───
--
-- Owner 2026-12-03, on the photo review in the app: 「加一个delete button因为看到
-- 有些重复的 或者不清楚的 没意义的 并且recut button不是每张图片 应该是全局的 在explore
-- 页面里显示」.
--
-- 1. A ruling may now be 'deleted': the person took the photo out (the photo
--    itself is rejected, like any editorial rejection).
-- 2. One Re-cut for the whole film applies every ruling at once — new
--    framings and removed shots. The cut is written straight away, but its
--    re-framed clips take a minute to render, so the assembly row waits as
--    'held'; the render worker turns it 'pending' when the last clip lands.
alter table public.subject_box_reviews
  drop constraint if exists subject_box_reviews_verdict_check;
alter table public.subject_box_reviews
  add constraint subject_box_reviews_verdict_check
    check (verdict in ('approved', 'redrawn', 'none', 'deleted'));

alter table public.tour_assemblies
  drop constraint if exists tour_assemblies_status_check;
alter table public.tour_assemblies
  add constraint tour_assemblies_status_check
    check (status in ('pending', 'processing', 'ready', 'failed', 'held'));
