-- ─── A person's ruling on a photo's subject box, with their reason ───
--
-- Owner 2026-12-03, after the web review page: 「在app 里explore 大图时显示这个
-- proposal 然后我再决定要approve还是重新定义一个范围 你可以在app里给一个input让我
-- 输入理由你可以learn as well」.
--
-- One row per ruling, never updated: what the box was, what the person made
-- of it, and why in their words. The newest row for a photo says whether its
-- box has been looked at; the reasons are read when the model's instructions
-- are revised (`scripts/admin/subject-box-reviews.ts`).
--
-- Service role only: written by the box route after it has checked the
-- caller, read by the same route and by the admin script.
create table if not exists public.subject_box_reviews (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.poi_photos (id) on delete cascade,
  agent_id uuid references public.agents (id) on delete set null,
  -- approved: the proposed box stands. redrawn: the person drew another.
  -- none: the person said the photo has no single subject.
  verdict text not null check (verdict in ('approved', 'redrawn', 'none')),
  -- The box and kind as proposed, before this ruling.
  box_before jsonb,
  kind_before text,
  source_before text,
  -- The box after it (null for 'none').
  box_after jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists subject_box_reviews_photo_idx
  on public.subject_box_reviews (photo_id, created_at desc);

alter table public.subject_box_reviews enable row level security;

comment on table public.subject_box_reviews is
  'Rulings on poi_photos.subject_box: approved / redrawn / none, with the reason given. Append-only. Service role only.';
