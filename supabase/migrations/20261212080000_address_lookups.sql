-- Address lookups (phase977). Owner, 2026-12-12, on `/demos/address-lookup-v2`:
-- 「1a … 开始」 and 「buyer 搜索房子地址要有支持」 — an agent pastes a client's
-- Zillow link or types an address, a buyer types one in Search, and the app
-- says which community the home is in.
--
-- One row per lookup that was opened (the Search row's preview while typing is
-- not kept): what was asked, where it landed, and whether that community has
-- a film. The communities without one that agents ask about most are the next
-- to film. Written by `/api/mobile/lookup` with the service role; RLS is on
-- with no policies, so no client reads or writes it.

create table public.address_lookups (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  -- Where it was asked: the Agent tab's Look up a home, or Search.
  source        text not null check (source in ('agent', 'search')),
  user_id       uuid references auth.users (id) on delete set null,
  -- The words or link as sent, and whether the address was read from a link.
  q             text not null,
  from_link     boolean not null default false,
  -- The geocoded street line and point; null when no house was found.
  address       text,
  lat           double precision,
  lng           double precision,
  community_id  uuid references public.communities (id) on delete set null,
  filmed        boolean not null default false
);

create index address_lookups_created_idx on public.address_lookups (created_at desc);
create index address_lookups_community_idx on public.address_lookups (community_id)
  where community_id is not null;

alter table public.address_lookups enable row level security;
