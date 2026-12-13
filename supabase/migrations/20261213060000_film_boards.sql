-- The storyboard review in the admin (phase1032).
--
-- Owner 2026-12-13: 「故事板是个重要卡点 主要就是照片本身的审核 现在就是我一个人在
-- 看 需要让多个人开始审核快速进行到渲染上线」. Until now a board was a static page
-- under /demos and his notes came back through chat. Now several people
-- review boards at /review: each one passes a film's photos (it is rendered,
-- off air) or sends back the shots it marks (only those are replaced), then
-- watches the cut and puts it on show.
--
--   film_boards       one row per board a reviewer is shown: the run, the
--                     shots in film order, where it stands, who holds it.
--                     A re-plan after a send-back is a new row (version + 1).
--   film_board_marks  one row per shot a reviewer sent back, with the reason.
--                     The reason is what later becomes a pipeline rule.
--   agents.is_reviewer  may use /review and nothing else of the admin (owner,
--                     on the design: a reviewer role apart from is_admin).
--   host_commands.action 'board'  what a board asks of the Mac — re-plan,
--                     render, put on show — with `args.boardId`.
--
-- Both tables are service-role only, like host_commands: RLS on, no policies.
-- The /review routes check the caller (`requireReviewer`) before they read or
-- write with the service key.

alter table public.agents
  add column if not exists is_reviewer boolean not null default false;

comment on column public.agents.is_reviewer is
  'May review film storyboards at /review (phase1032). Grants nothing else of the admin; is_admin implies it.';

create table public.film_boards (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('community', 'city')),
  community_id  uuid references public.communities(id) on delete cascade,
  city_id       uuid references public.cities(id) on delete cascade,
  -- community_tour_runs.id or city_tour_runs.id, after `kind`.
  run_id        uuid not null,
  version       integer not null default 1,
  -- The shots' poi_photos ids in film order, as the reviewer saw them.
  photo_ids     uuid[] not null,
  state         text not null default 'review'
                  check (state in ('review', 'fixing', 'rendering', 'watch', 'live', 'show', 'closed')),
  -- What the last thing asked of the Mac said when it failed; cleared on a retry.
  error         text,
  -- A note sent back with a cut, shown on the next version's board.
  note          text,
  held_by       uuid references public.agents(id) on delete set null,
  held_at       timestamptz,
  passed_by     uuid references public.agents(id) on delete set null,
  passed_at     timestamptz,
  -- The off-air cut a render made (tour_assemblies / city_tour_assemblies).
  assembly_id   uuid,
  shown_by      uuid references public.agents(id) on delete set null,
  shown_at      timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((kind = 'community') = (community_id is not null)),
  check ((kind = 'city') = (city_id is not null))
);

create index film_boards_state_idx on public.film_boards (state, updated_at desc);
create index film_boards_community_idx on public.film_boards (community_id, version desc);
create index film_boards_city_idx on public.film_boards (city_id, version desc);
-- One open board per place: a new version closes the last.
create unique index film_boards_one_open_community
  on public.film_boards (community_id) where state <> 'closed' and community_id is not null;
create unique index film_boards_one_open_city
  on public.film_boards (city_id) where state <> 'closed' and city_id is not null;

alter table public.film_boards enable row level security;

create table public.film_board_marks (
  id          bigint generated always as identity primary key,
  board_id    uuid not null references public.film_boards(id) on delete cascade,
  photo_id    uuid not null references public.poi_photos(id) on delete cascade,
  -- 1-based shot number on that board.
  position    integer not null,
  reason      text not null,
  note        text,
  marked_by   uuid references public.agents(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index film_board_marks_board_idx on public.film_board_marks (board_id);
create index film_board_marks_created_idx on public.film_board_marks (created_at desc);

alter table public.film_board_marks enable row level security;

alter table public.host_commands
  drop constraint host_commands_action_check,
  add constraint host_commands_action_check check (action in ('restart', 'tour-step', 'board'));
