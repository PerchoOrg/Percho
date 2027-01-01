-- When the agent last looked at what a client answered on a list (phase1646).
--
-- A client with an account has a conversation, and their shortlist is a message
-- in it: unread until the agent opens it. One with no account has none, so the
-- shortlist reached the agent's list of clients with no dot and no count. Their
-- row is unread while `answered_at` is later than this.
--
-- With a default, and nothing to fill in: a shortlist sent before today counts
-- as seen.

alter table public.community_picks
  add column answers_seen_at timestamptz not null default now();
