-- A client's page with one message field for everyone (phase1172). Owner,
-- 2026-12-22, of a client who had only opened her list on the web: 「如果用户
-- 没有注册 现在不允许说话 那发送的那些东西却可以看到 很奇怪」, then on
-- /demos/client-chat-v1: 「没装app的也可以写 但是提示收不到 网页不负责对话 要对话
-- 需要下载」, 「这里应该允许能分享房子本身」, and 「做」 on /demos/client-chat-v2.
--
-- agent_threads   a thread may wait for its buyer: what an agent writes to a
--                 client with no account is kept in a thread of the name the
--                 agent knows them by, and joins the buyer's own thread when
--                 they sign in and open a list of theirs.
--   buyer_id        null while the thread waits
--   client_key      the client's name as two typings of it compare (`nameKey`),
--                   set while the thread waits and only then; one per agent
--   buyer_name      for a waiting thread, the name as the agent typed it
--   A list never points at a waiting thread: `community_picks.thread_id` is a
--   thread with an account, as before, so a list with none still goes out by
--   its link.
-- agent_messages  may carry a home, as it could a community; its words may
--                 then be none.
--   listing_id      the home sent

alter table public.agent_threads alter column buyer_id drop not null;

alter table public.agent_threads
  add column client_key text check (char_length(client_key) between 1 and 200);

alter table public.agent_threads
  add constraint agent_threads_whose_check check ((buyer_id is null) <> (client_key is null));

create unique index agent_threads_waiting_idx
  on public.agent_threads (agent_id, client_key)
  where buyer_id is null;

alter table public.agent_messages drop constraint agent_messages_body_check;
alter table public.agent_messages
  add constraint agent_messages_body_check check (char_length(body) <= 2000);

alter table public.agent_messages
  add column listing_id uuid references public.listings (id) on delete set null;
