'use client';

import { type AdminColumn, AdminTable } from '@/app/admin/_components/AdminTable';
import type { TourState } from '@/lib/communities/tour-index';
import Link from 'next/link';

export type CommunityNearbyRow = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  /** `community_tour_runs.status` of the newest run; null = never run. */
  stage: string | null;
  runCount: number;
  poiCount: number;
  poiApproved: number;
  videosReady: number;
  videosFailed: number;
  lastActivityAt: string | null;
  /** Formatted on the server — see the note at the call site. */
  lastActivityLabel: string;
  /** Where the place stands, in a word (`tourState`). */
  film: TourState;
  /** A frame of its newest film; null when it has none. */
  thumb: string | null;
  /** Film watches in the app over the last 30 days. */
  watches: number;
};

/** The state column: what to call it, how to colour it, where it sorts. */
const STATES: Record<TourState, { label: string; tone: string; rank: number }> = {
  stuck: { label: 'Stuck', tone: 'bg-red-50 text-red-700 border-red-200', rank: 0 },
  failed: { label: 'Failed', tone: 'bg-red-50 text-red-700 border-red-200', rank: 1 },
  working: { label: 'In progress', tone: 'bg-blue-50 text-blue-700 border-blue-200', rank: 2 },
  live: { label: 'Live', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', rank: 3 },
  withdrawn: { label: 'Withdrawn', tone: 'bg-amber-50 text-amber-700 border-amber-200', rank: 4 },
  none: { label: '—', tone: 'border-transparent text-ink2', rank: 5 },
};

/**
 * The pipeline's own status values, in the order they happen, with the label
 * and tone the index shows.
 *
 * `review` is amber because it is the only stage waiting on the owner: the
 * photo gate stops the run until he approves or rejects, so a table of green
 * "assembled" rows with one amber "review" row is a to-do list.
 */
const STAGES: Record<string, { label: string; rank: number; tone: string }> = {
  researching: { label: 'Research', rank: 1, tone: 'text-ink2' },
  resolving: { label: 'Resolve', rank: 2, tone: 'text-ink2' },
  fetching_photos: { label: 'Photos', rank: 3, tone: 'text-blue-500' },
  tagging: { label: 'Tagging', rank: 4, tone: 'text-blue-500' },
  review: { label: 'Review', rank: 5, tone: 'text-amber-500' },
  generating: { label: 'Rendering', rank: 6, tone: 'text-blue-500' },
  assembled: { label: 'Assembled', rank: 7, tone: 'text-emerald-500' },
  failed: { label: 'Failed', rank: 8, tone: 'text-red-500' },
};

/**
 * The City Tour index (phase318) is the same table over the city tables —
 * only the first column's name and where a row opens differ.
 */
const columnsFor = (nameHeader: string, hrefBase: string): AdminColumn<CommunityNearbyRow>[] => [
  {
    key: 'name',
    header: nameHeader,
    sortValue: (r) => r.name,
    render: (r) => (
      <span className="flex items-center gap-2.5">
        {r.thumb ? (
          // A Stream thumbnail, sized by its own URL — nothing for next/image to do.
          <img
            src={r.thumb}
            alt=""
            loading="lazy"
            className="h-10 w-[72px] shrink-0 rounded-md bg-bg object-cover"
          />
        ) : (
          <span className="h-10 w-[72px] shrink-0 rounded-md border border-line border-dashed" />
        )}
        <span className="font-medium">{r.name}</span>
      </span>
    ),
  },
  {
    key: 'location',
    header: 'Location',
    sortValue: (r) => `${r.state ?? ''} ${r.city ?? ''}`,
    render: (r) => (
      <span className="text-ink2">{[r.city, r.state].filter(Boolean).join(', ') || '—'}</span>
    ),
  },
  {
    // What a person wants first: is there a film, and if not, why not. The
    // pipeline's own stage name follows only where it says something more —
    // which step a run is in, or stopped in.
    key: 'state',
    header: 'Film',
    sortValue: (r) => STATES[r.film].rank,
    render: (r) => {
      const s = STATES[r.film];
      const step = r.stage ? (STAGES[r.stage]?.label ?? r.stage) : null;
      return (
        <span className="flex items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-[11px] ${s.tone}`}>{s.label}</span>
          {(r.film === 'working' || r.film === 'stuck') && step && (
            <span className="text-ink2 text-xs">at {step}</span>
          )}
          {r.runCount > 1 && <span className="text-ink2 text-xs">{r.runCount} runs</span>}
        </span>
      );
    },
  },
  {
    key: 'pois',
    header: 'POIs',
    align: 'right',
    sortValue: (r) => r.poiCount,
    render: (r) =>
      r.poiCount === 0 ? (
        <span className="text-ink2">—</span>
      ) : (
        <>
          <span className="text-emerald-500">{r.poiApproved}</span>
          <span className="text-ink2"> / {r.poiCount}</span>
        </>
      ),
  },
  {
    // Finished films, from `tour_assemblies` — the thing the whole pipeline is
    // for. This used to count `generated_videos` (the bucket-video pipeline),
    // which is why every row read 0/0.
    key: 'videos',
    header: 'Cuts',
    align: 'right',
    sortValue: (r) => r.videosReady * 1000 + r.videosFailed,
    render: (r) =>
      r.videosReady === 0 && r.videosFailed === 0 ? (
        <span className="text-ink2">—</span>
      ) : (
        <>
          <span className="text-emerald-500">{r.videosReady}</span>
          {r.videosFailed > 0 && <span className="text-red-500"> +{r.videosFailed} failed</span>}
        </>
      ),
  },
  {
    key: 'watches',
    header: 'Watches, 30 d',
    align: 'right',
    sortValue: (r) => r.watches,
    render: (r) =>
      r.watches === 0 ? <span className="text-ink2">—</span> : <span>{r.watches}</span>,
  },
  {
    // The page hands rows down newest-touched-first, where "touched" means the
    // pipeline OR the community record; without a time on screen that order
    // reads as random.
    key: 'activity',
    header: 'Last activity',
    align: 'right',
    sortValue: (r) => r.lastActivityAt ?? '',
    render: (r) => <span className="text-ink2">{r.lastActivityLabel}</span>,
  },
  {
    key: 'open',
    header: '',
    align: 'right',
    render: (r) => (
      <Link href={`${hrefBase}/${r.id}`} className="text-sm text-blue-500 hover:underline">
        Open →
      </Link>
    ),
  },
];

const COMMUNITY_COLUMNS = columnsFor('Community', '/admin/pipeline/community-nearby');
const CITY_COLUMNS = columnsFor('City', '/admin/pipeline/city-tours');

export default function CommunityNearbyTable({
  rows,
  kind = 'community',
}: {
  rows: CommunityNearbyRow[];
  kind?: 'community' | 'city';
}) {
  if (kind === 'city') {
    // A handful of rows, all fetched: search in the browser.
    return (
      <AdminTable
        rows={rows}
        columns={CITY_COLUMNS}
        rowKey={(r) => r.id}
        searchable={(r) => `${r.name} ${r.state ?? ''}`}
        emptyMessage="No cities yet."
        searchPlaceholder="Search cities…"
        minWidth={980}
      />
    );
  }
  return (
    <AdminTable
      rows={rows}
      columns={COMMUNITY_COLUMNS}
      rowKey={(r) => r.id}
      searchable={(r) => `${r.name} ${r.city ?? ''} ${r.state ?? ''}`}
      // Search the whole table, not the page's 500-row window: there are ~8.7k
      // communities and the window stops partway through the B's.
      serverSearchParam="q"
      emptyMessage="No communities found."
      searchPlaceholder="Search all communities…"
      minWidth={980}
    />
  );
}
