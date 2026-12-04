-- phase678: an assembled film is uploaded twice — the BODY (no end card; its
-- music and narration end inside it), which the phone plays before drawing
-- its own last page, and the whole film with the card joined on (the web's
-- and a shared file's, `cf_stream_uid` as before). Owner 2026-12-04:
-- 「你把最后一页的声音cut掉了 … 应该把最后这个页面抽出来单独拼接」.
-- Equal to cf_stream_uid when the film has no card; null on older cuts.
alter table public.tour_assemblies
  add column if not exists body_stream_uid text;

alter table public.city_tour_assemblies
  add column if not exists body_stream_uid text;

comment on column public.tour_assemblies.body_stream_uid is
  'Cloudflare Stream uid of the film without its end card (phase678).';
comment on column public.city_tour_assemblies.body_stream_uid is
  'Cloudflare Stream uid of the film without its end card (phase678).';
