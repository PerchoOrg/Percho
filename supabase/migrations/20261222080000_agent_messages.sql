-- Messages between a buyer and an agent, in the app (phase1136). Owner,
-- 2026-12-21, of the "Ask Vivian" sheet that offered only an email:
-- 「发邮件friction太高 能不能做站内的消息 先设计」, then 「做」 off
-- /demos/agent-messages-v2.
--
-- agent_threads   one per buyer and agent, whichever community was asked
--                 about. It is also the agent's client (「应该有一个板块是专门
--                 维护clients的」): their picks lists point at it.
--   buyer_name        what the buyer gave as their name; null until known
--   *_read_at         when each side last had the thread open
--   *_mailed_at       an email said there is a message; cleared when that
--                     side opens the thread, so one email per visit at most
--   *_blocked_at      that side wants no more messages; neither can send
-- agent_messages  text only. `question` is the key of the ready-made question
--                 sent as it stood, so the buyer's thread can show it in
--                 their language; `community_id` the card it was sent from.
--                 The id is made on the phone, so a retry never sends twice.
-- community_picks.thread_id   the client the list is for, once they are
--                 known: set when a signed-in buyer opens the list, or by the
--                 agent. Null, the list belongs to the name typed on it.
--
-- An account deleted takes its threads and messages with it (both ends
-- cascade); its lists stay with the agent, under the typed name.
--
-- Reports go to `app_feedback`, whose emails and admin page they use; their
-- screen is 'messages'.
--
-- Server-only, as the picks tables: RLS on, no policies. The routes under
-- /api/mobile/messages and /api/mobile/agent/clients verify the session.

create table public.agent_threads (
  id                uuid primary key default gen_random_uuid(),
  agent_id          uuid not null references public.agents (id) on delete cascade,
  buyer_id          uuid not null references auth.users (id) on delete cascade,
  buyer_name        text check (char_length(buyer_name) between 1 and 80),
  buyer_read_at     timestamptz,
  agent_read_at     timestamptz,
  buyer_mailed_at   timestamptz,
  agent_mailed_at   timestamptz,
  buyer_blocked_at  timestamptz,
  agent_blocked_at  timestamptz,
  created_at        timestamptz not null default now(),
  unique (agent_id, buyer_id)
);

create index agent_threads_buyer_idx on public.agent_threads (buyer_id);

create table public.agent_messages (
  id            uuid primary key,
  thread_id     uuid not null references public.agent_threads (id) on delete cascade,
  sender        text not null check (sender in ('buyer', 'agent')),
  body          text not null check (char_length(body) between 1 and 2000),
  question      text check (char_length(question) between 1 and 40),
  community_id  uuid references public.communities (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index agent_messages_thread_idx on public.agent_messages (thread_id, created_at desc);

alter table public.agent_threads enable row level security;
alter table public.agent_messages enable row level security;

alter table public.community_picks
  add column thread_id uuid references public.agent_threads (id) on delete set null;

create index community_picks_thread_idx on public.community_picks (thread_id)
  where thread_id is not null;

alter table public.app_feedback drop constraint app_feedback_screen_check;
alter table public.app_feedback
  add constraint app_feedback_screen_check
  check (screen in ('you', 'community', 'city', 'site', 'messages'));
