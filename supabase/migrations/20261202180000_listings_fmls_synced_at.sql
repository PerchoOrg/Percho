-- When an FMLS listing was last re-read from the Bridge feed (phase545).
--
-- FMLS listings were written once by the importer, so the "Updated from
-- FMLS" date every card carries (VOW rule 12.3(h)) read `created_at`.
-- `scripts/admin/refresh-fmls-listings.ts` now re-reads each live FMLS
-- listing on a schedule and stamps this column on every successful read;
-- the date shown reads it, falling back to `created_at` for a row the
-- refresh has not reached yet.
--
-- Nullable, no backfill: null means "never refreshed". No policy change.
alter table public.listings
  add column if not exists fmls_synced_at timestamptz;

comment on column public.listings.fmls_synced_at is
  'Last successful re-read of this listing from the FMLS Bridge feed (scripts/admin/refresh-fmls-listings.ts). Null for listings never refreshed or not from FMLS.';
