-- How much the project keeps in file storage, for the admin's Mac mini page
-- (phase1268). Owner 2026-12-25: 「还有别的需要monitor的吗？」, then 「加」.
--
-- The `storage` schema is not exposed through the API, and the plan's 100 GB
-- were passed without anybody seeing it: 170 GB that day, 40 to 60 more a
-- week. With the spend cap on, passing a quota stops the project
-- (2026-12-10). One number, read by the Mac's reporter with the service key.
create function public.storage_bytes()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o
$$;

revoke all on function public.storage_bytes() from public, anon, authenticated;
grant execute on function public.storage_bytes() to service_role;
