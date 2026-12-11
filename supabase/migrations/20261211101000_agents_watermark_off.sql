-- The Percho mark over the films on shared pages (phase932). Owner, 2026-12-11:
-- 「分享网页里的视频要有logo和水印 花钱可以取消 （要做支付）」 — every film on a
-- page an agent shares (`/p/<code>`, `/watch/…?agent=`) carries Percho's logo
-- and see-through name; an agent who pays has it taken off. Set by hand until
-- billing sets it. Everyone starts with the mark.

alter table public.agents
  add column watermark_off boolean not null default false;
