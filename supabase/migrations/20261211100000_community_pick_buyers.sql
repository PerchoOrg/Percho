-- The buyers a list reached in the app (phase931). Owner, 2026-12-11: 「做b」 —
-- the link opens the list in the app when it is installed, and a signed-in
-- buyer who opens it there keeps it under FROM YOUR AGENT, whatever email they
-- signed up with (until now a list was found only by the email they followed
-- it with). The agent who made the list is never recorded as its buyer.
-- Server-only, as the other picks tables: RLS on, no policies.

create table public.community_pick_buyers (
  pick_id    uuid not null references public.community_picks (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  opened_at  timestamptz not null default now(),
  primary key (pick_id, user_id)
);

create index community_pick_buyers_user_idx on public.community_pick_buyers (user_id);

alter table public.community_pick_buyers enable row level security;
