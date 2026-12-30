-- The cover of a basic card, chosen by a reviewer (phase1567; owner 2026-12-30:
-- 「保留所有照片同时让我可以选择哪一张当做封面」). The photograph chosen last is the
-- cover; where none was, `coverFirst` (lib/basic-cards/photos.ts) picks it.
alter table public.basic_card_photos
  add column cover_at timestamptz,
  add column cover_by uuid references auth.users (id) on delete set null;
