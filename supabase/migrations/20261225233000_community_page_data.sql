-- What a community's page is computed from, kept in the database (phase1306).
--
-- The place facts of its Safety block, the county's home values, the drive to
-- the nearest highway and the drive to each place of work were four JSON files
-- under scripts/admin/data/, written wherever the importer ran. The pipeline
-- ran them on the Mac, nobody committed the result, and the only current
-- copies were uncommitted files in one checkout (audit, 2026-12-25). A step's
-- state belongs here (CLAUDE.md §11).
--
-- One row a community and kind; `data` is what the importer kept for it, in
-- the shape the file had (`apps/web/lib/communities/page-data.ts`). The page
-- itself is still `communities.profile`, built from these by
-- `scripts/admin/upsert-community-profile.ts`.
--
-- Service-role only, like film_boards: RLS on, no policies.

create table public.community_page_data (
  community_id uuid not null references public.communities(id) on delete cascade,
  kind         text not null check (kind in ('safety', 'values', 'highway', 'commute')),
  data         jsonb not null,
  as_of        timestamptz not null default now(),
  primary key (community_id, kind)
);

create index community_page_data_kind on public.community_page_data (kind, community_id);

alter table public.community_page_data enable row level security;
