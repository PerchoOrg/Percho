-- A cut's shots as a card reads them (phase1590).
--
-- Of a shot the feed takes its place, its length and whose photograph it is.
-- The rest is the pipeline's (what was asked of the engine, what is said over
-- it, how it is framed) and was half of what every feed read of the database:
-- 14 MB for 889 films, 7 without it, and the database makes it sooner than it
-- hands over the whole.
--
-- ADDITIVE. A view, and one of this morning's put again with the same columns;
-- no table, column, policy or row is changed.

create view public.community_cut_shots with (security_invoker = true) as
select
  a.id,
  (
    select coalesce(
      jsonb_agg(
        shot.clip - '{vo_line,photo_id,label,chip_label,overflow,prompt,move,engine,letterbox,ai_generated,camera_fixed,sort_order,stop,home,clip_s}'::text[]
        order by shot.at
      ),
      '[]'::jsonb
    )
    from jsonb_array_elements(a.ordered_clips) with ordinality as shot(clip, at)
  ) as ordered_clips,
  a.narration -> 'cues' as cues
from public.tour_assemblies a;

-- A city's film: its newest ready cut, its shots the same way.
create or replace view public.city_cuts_in_use with (security_invoker = true) as
select
  a.city_id,
  c.geo_unit_id,
  a.cf_stream_uid,
  a.body_stream_uid,
  (
    select coalesce(
      jsonb_agg(
        shot.clip - '{callout,photo_id,label,chip_label,overflow,prompt,move,engine,letterbox,ai_generated,camera_fixed,sort_order,vo_line,stop,home,clip_s}'::text[]
        order by shot.at
      ),
      '[]'::jsonb
    )
    from jsonb_array_elements(a.ordered_clips) with ordinality as shot(clip, at)
  ) as ordered_clips,
  a.narration -> 'cues' as cues
from (
  select distinct on (city_id) id
  from public.city_tour_assemblies
  where status = 'ready'
    and cf_stream_uid is not null
  order by city_id, created_at desc, id
) newest
join public.city_tour_assemblies a on a.id = newest.id
join public.cities c on c.id = a.city_id;

-- The server reads them with the service role alone.
revoke all on public.community_cut_shots from anon, authenticated;
revoke all on public.city_cuts_in_use from anon, authenticated;
