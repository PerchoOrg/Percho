-- Community Picks by person (phase1636). Owner, 2026-12-31: 「每个人他的选项选择
-- 应该是单独的，要单独记录、单独呈现。不能混在一起，不能 override」, 「用逗号分开每个人
-- … 自动创建多个 clients … 每个人可以自己打开之后 去 claim 自己的名字，然后开始对接上」.
--
-- Each person has their own list, a row of `community_picks` as before: what
-- they answer is theirs. What is new is how a person finds theirs through a
-- link that is not only for them, and whose browser or account it is. Columns
-- only, all with a default: every list made before reads as it did.

alter table public.community_picks
  -- A link for several people: nobody's own list. With named lists under it
  -- (`from_id`) each opener taps their name; with none, anyone answers.
  add column shared boolean not null default false,
  -- The link this list was made or opened from. A list outlives it.
  add column from_id uuid references public.community_picks (id) on delete set null,
  -- Made by somebody who opened the link, not by the agent.
  add column self_made boolean not null default false,
  -- Its person has not said their name yet; `client_name` is a stand-in.
  add column unnamed boolean not null default false,
  -- The browser whose list it is (the page's random id, phase1071), set at its
  -- first answer; and the other browsers where the same person said it is them.
  add column browser text check (browser ~ '^[a-z0-9]{8,32}$'),
  add column more_browsers text[] not null default '{}',
  -- The account whose list it is, and since when.
  add column buyer_id uuid references auth.users (id) on delete set null,
  add column claimed_at timestamptz;

-- Two answers sent at once make one list.
create unique index community_picks_from_browser_idx
  on public.community_picks (from_id, browser)
  where from_id is not null and browser is not null;
create unique index community_picks_from_buyer_idx
  on public.community_picks (from_id, buyer_id)
  where from_id is not null and buyer_id is not null;
create index community_picks_from_idx on public.community_picks (from_id)
  where from_id is not null;
create index community_picks_owner_idx on public.community_picks (buyer_id)
  where buyer_id is not null;

-- When an account connected with the agent by the agent's own link or code, and
-- not by a list: such a client is the agent's before either has written.
alter table public.agent_threads add column joined_at timestamptz;
