-- phase1651: a home under contract is held beside the homes for sale.
--
-- Owner, 2027-01-01: search reads the homes that are active or pending now.
-- The refresh brought in Active homes only, so a community whose every home
-- is under contract read as one with none. Those homes come in as 'pending':
-- every read there is asks for status = 'active' and the public policies say
-- the same, so nothing on a phone changes until the new search reads both.
--
-- A home that was for sale here and has since gone under contract stays
-- 'active', as it was, marked by home_details.status; that field, not this
-- column, says what a home is now.
alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings
  add constraint listings_status_check
    check (status in ('active', 'pending', 'inactive'));
