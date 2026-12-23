'use client';

import { type AdminColumn, AdminTable } from '@/app/admin/_components/AdminTable';
import type { FilmSummary } from '@/lib/communities/tour-films';
import { formatLength } from '@/lib/communities/tour-films';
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
  /** The film on show (or, with none, the newest off-air cut); null = no film. */
  cut: (FilmSummary & { offAir: boolean }) | null;
  /** A ready off-air cut newer than the film on show, waiting for review. */
  review: boolean;
  /** A film step left for the Mac and not finished. */
  macStep: { step: string; running: boolean } | null;
  lastActivityAt: string | null;
  /** Formatted on the server — see the note at the call site. */
  lastActivityLabel: string;
  /** Where the place stands, in a word (`tourState`). */
  film: TourState;
  /** A frame of the film described; null when it has none. */
  thumb: string | null;
};

/** The state column: what to call it, how to colour it, where it sorts. */
const STATES: Record<TourState, { label: string; tone: string; rank: number }> = {
  stuck: { label: 'Stuck', tone: 'bg-red-50 text-red-700 border-red-200', rank: 0 },
  failed: { label: 'Failed', tone: 'bg-red-50 text-red-700 border-red-200', rank: 1 },
  toReview: { label: 'To review', tone: 'bg-amber-50 text-amber-700 border-amber-200', rank: 2 },
  noFootage: { label: 'No footage', tone: 'bg-amber-50 text-amber-700 border-amber-200', rank: 2 },
  working: { label: 'In progress', tone: 'bg-blue-50 text-blue-700 border-blue-200', rank: 2 },
  live: { label: 'Live', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', rank: 3 },
  withdrawn: { label: 'Withdrawn', tone: 'bg-amber-50 text-amber-700 border-amber-200', rank: 4 },
  researched: { label: 'Researched', tone: 'border-line text-ink2', rank: 5 },
  none: { label: '—', tone: 'border-transparent text-ink2', rank: 6 },
};

/** A film cut but never put on show: `tourState` reads it as live. */
const OFF_AIR = { label: 'Off air', tone: 'bg-amber-50 text-amber-700 border-amber-200', rank: 3 };
const stateOf = (r: CommunityNearbyRow) =>
  r.film === 'live' && r.cut?.offAir ? OFF_AIR : STATES[r.film];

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
    header: 'Status',
    sortValue: (r) => stateOf(r).rank,
    render: (r) => {
      const s = stateOf(r);
      const step = r.stage ? (STAGES[r.stage]?.label ?? r.stage) : null;
      return (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`rounded-full border px-2 py-0.5 text-[11px] ${s.tone}`}>{s.label}</span>
          {(r.film === 'working' || r.film === 'stuck') && step && (
            <span className="text-ink2 text-xs">at {step}</span>
          )}
          {r.macStep && (
            <span className="text-blue-600 text-xs">
              Mac: {r.macStep.step} {r.macStep.running ? 'running' : 'queued'}
            </span>
          )}
          {r.review && !r.cut?.offAir && (
            <span className="text-amber-600 text-xs">new cut to review</span>
          )}
          {r.runCount > 1 && <span className="text-ink2 text-xs">{r.runCount} runs</span>}
        </span>
      );
    },
  },
  {
    key: 'photos',
    header: 'Photos',
    align: 'right',
    sortValue: (r) => r.cut?.photos ?? -1,
    render: (r) =>
      r.cut ? (
        <span className="tabular-nums">{r.cut.photos}</span>
      ) : (
        <span className="text-ink2">—</span>
      ),
  },
  {
    // The film's parts as it plays them, each with its photos and seconds.
    key: 'sections',
    header: 'Parts',
    sortValue: (r) => r.cut?.sections.length ?? -1,
    render: (r) =>
      r.cut ? (
        <span className="flex max-w-[460px] flex-wrap gap-1">
          {r.cut.sections.map((s) => (
            <span
              key={s.name}
              className="whitespace-nowrap rounded-md border border-line bg-bg px-1.5 py-0.5 text-[11px]"
            >
              {s.name} <span className="font-medium tabular-nums">{s.photos}</span>
              <span className="text-ink2 tabular-nums"> · {Math.round(s.seconds)}s</span>
            </span>
          ))}
        </span>
      ) : (
        <span className="text-ink2 text-xs">No film yet</span>
      ),
  },
  {
    key: 'length',
    header: 'Length',
    align: 'right',
    sortValue: (r) => r.cut?.seconds ?? -1,
    render: (r) =>
      r.cut ? (
        <span className="tabular-nums">{formatLength(r.cut.seconds)}</span>
      ) : (
        <span className="text-ink2">—</span>
      ),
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
      <Link href={`${hrefBase}/${r.id}`} className="text-sm text-green hover:underline">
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
        minWidth={1180}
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
      minWidth={1180}
    />
  );
}
