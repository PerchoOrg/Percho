-- Basic cards on /review (phase1546; owner 2026-12-30: 「admin review里 上线的分成
-- 基本和视频两种 好管理」).
--
-- A reviewer may take a photograph off a card: the row stays, so that the same
-- photograph is not found again as new, and `out_at` says it is not shown.
alter table public.basic_card_photos
  add column out_at timestamptz,
  add column out_by uuid references auth.users (id) on delete set null;

-- The places that have a basic card: photographs chosen, and no film on show.
-- `security_invoker`: read through the table's own RLS, which lets in the
-- service role alone.
create view public.basic_card_places with (security_invoker = true) as
select 'community'::text as level, c.id as place_id, c.name, c.city, c.state, p.made_at
from public.basic_card_photos p
join public.communities c on c.id = p.community_id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.community_id = c.id and b.state = 'show')
union all
select 'city', c.id, c.name, null, c.state, p.made_at
from public.basic_card_photos p
join public.cities c on c.id = p.city_id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.city_id = c.id and b.state = 'show')
union all
select 'area', m.id, m.name, null, m.state, p.made_at
from public.basic_card_photos p
join public.metro_areas m on m.id = p.metro_area_id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.metro_area_id = m.id and b.state = 'show');

revoke all on public.basic_card_places from anon, authenticated;
