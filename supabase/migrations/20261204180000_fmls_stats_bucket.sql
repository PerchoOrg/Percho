-- The file /admin/fmls reads (phase666): five years of FMLS closed sales and
-- today's active listings, counted ahead of time by month × city × home type
-- × new/resale × price bin, plus a ranking of communities and listing offices.
-- Built on the Mac by scripts/admin/build-fmls-stats.ts and replaced whole on
-- every run.
--
-- A file, not a table: the page reads all of it at once and sums it in the
-- browser, and nothing joins to it.
--
-- Private, and no policy on storage.objects names it, so only the service
-- role reads or writes. The admin page hands the browser a short-lived signed
-- URL after requireAdmin(). The file holds counts and sums — no listing,
-- address or agent — but it is derived from licensed FMLS data and is not for
-- a buyer-facing surface.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fmls-stats', 'fmls-stats', false, 20971520, array['application/json'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
