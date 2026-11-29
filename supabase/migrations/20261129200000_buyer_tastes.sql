-- ─── A signed-in buyer's taste, kept with their account ───
--
-- Owner 2026-11-29: 「要做 … 5」 — what the feed has learned of a buyer (their
-- hearts and thumbs-downs, what they looked into, their answers, the places
-- they hid, What matters to you) follows them to a new phone instead of
-- starting over (`apps/mobile/state/taste-sync.ts`).
--
-- One row per account. `state` is the phone's own record, versioned inside
-- (`v`), merged on the phone at sign-in (`lib/feed/taste-merge.ts`). Written
-- by the phone with the anon key under RLS, as `saved_*` are: a buyer reads
-- and writes their own row and no other. No service-role path reads it.
--
-- What it is not: who the buyer is. No name, no email, no location — the ids
-- of places and the weights the ranking keeps. It goes when the account goes.
create table public.buyer_tastes (
  user_id     uuid primary key references auth.users on delete cascade,
  state       jsonb not null,
  updated_at  timestamptz not null default now(),
  -- The phone keeps it small (RECENT is capped, answers ≤ 60); this is the
  -- ceiling against a runaway client, not a size anyone reaches.
  constraint buyer_tastes_state_size check (pg_column_size(state) <= 262144)
);

comment on table public.buyer_tastes is
  'A signed-in buyer''s feed taste (signals, hidden places, RECENT, stated priorities), kept with the account. Own row only.';

alter table public.buyer_tastes enable row level security;

create policy "buyer reads own taste" on public.buyer_tastes
  for select to authenticated
  using (user_id = auth.uid());

create policy "buyer writes own taste" on public.buyer_tastes
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "buyer updates own taste" on public.buyer_tastes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "buyer deletes own taste" on public.buyer_tastes
  for delete to authenticated
  using (user_id = auth.uid());

-- RLS gates rows; the role also needs the table (baseline grants nothing).
grant select, insert, update, delete on public.buyer_tastes to authenticated;
