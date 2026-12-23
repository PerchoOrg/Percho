-- A message that went out as a link (phase1182). Owner, 2026-12-23, of homes
-- he had sent a client with no account by text message, under which the
-- conversation said "Not delivered": 「这个我已经通过短信share了 这里应该说deliver
-- 了 只是没用app 或者别的措辞 不然不准确」.
--
-- agent_messages.by_link   the agent passed this on themselves — the share
--                 sheet, a link — and it is kept in the conversation as the
--                 record of that. It was not sent in the app, and it is not
--                 undelivered: the conversation says "Sent as a link".

alter table public.agent_messages
  add column by_link boolean not null default false;

-- The homes already passed on that way: since the app's update of 2026-12-23
-- 08:36 UTC a home is recorded for a client with no account only after its
-- link has gone by the share sheet (phase1179), which is what this column now
-- says. A handful of rows, the owner's own of that morning among them.
update public.agent_messages m
   set by_link = true
  from public.agent_threads t
 where t.id = m.thread_id
   and t.buyer_id is null
   and m.sender = 'agent'
   and m.listing_id is not null
   and m.created_at >= '2026-12-23 08:36:00+00';
