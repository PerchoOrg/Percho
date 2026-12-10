/**
 * /admin/pipeline/bucket-jobs — the Jobs tab: every kind of job the film
 * pipeline runs, with how many were made, how many failed, and why (phase610).
 *
 * Owner 2026-12-02: "video jobs - need to categorize the jobs and show the
 * success rate instead of the individual ones". Until now this page merged
 * single rows from six tables, a hundred of each, into one list. A row here
 * is a kind of job; the single rows that matter — the failures — are under
 * it, grouped by reason. What is waiting right now, queue by queue, is on the
 * Mac mini tab.
 *
 * Left out: `generated_videos` (bucket videos — eight rows, all superseded),
 * `render_jobs` (the one-shot home tour — nothing since August) and
 * `ai_tour_videos` (one row). Nothing writes to them any more.
 *
 * The address keeps its old name; it is in bookmarks and the tab reads "Jobs".
 */

import { type JobCategory, type JobRow, type Span, summarize } from '@/lib/jobs/summary';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { formatAge, formatDuration, formatUsd } from '@/lib/worker-hub/format';

export const dynamic = 'force-dynamic';

const PAGE = 1000;

/** PostgREST answers at most 1000 rows; a queue table is read to its end. */
async function readAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < 100; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(`${what} read failed: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return rows;
}

const ENGINES: Record<string, { label: string; hint: string; paid?: boolean }> = {
  kenburns: { label: 'Ken Burns', hint: 'pan and zoom over a photo — free, on the Mac' },
  depthflow: { label: 'DepthFlow', hint: 'depth move over a photo — free, on the Mac' },
  seedance: { label: 'Seedance', hint: 'generated motion — paid, through OpenRouter', paid: true },
  footage: { label: 'Footage', hint: "an agent's own video, trimmed" },
};

const pct = (s: Span) =>
  s.rate === null ? '—' : `${(s.rate * 100).toFixed(s.rate === 1 ? 0 : 1)}%`;

function SpanCells({ span }: { span: Span }) {
  const bad = span.rate !== null && span.rate < 0.95;
  return (
    <>
      <td className="px-2 py-2 text-right tabular-nums">{span.done.toLocaleString()}</td>
      <td
        className={`px-2 py-2 text-right tabular-nums ${span.failed > 0 ? 'text-red-600' : 'text-ink2'}`}
      >
        {span.failed}
      </td>
      <td
        className={`border-line border-r px-2 py-2 text-right font-semibold tabular-nums ${bad ? 'text-red-600' : ''}`}
      >
        {pct(span)}
      </td>
    </>
  );
}

function CategoryRows({ c, now }: { c: JobCategory; now: number }) {
  const open = c.waiting + c.running;
  return (
    <>
      <tr className="border-line/60 border-t align-top">
        <td className="py-2 pr-2 pl-6">
          <div className="font-medium">{c.label}</div>
          <div className="text-[11px] text-ink2">{c.hint}</div>
        </td>
        <SpanCells span={c.day} />
        <SpanCells span={c.week} />
        <SpanCells span={c.all} />
        <td className="px-2 py-2 text-right tabular-nums">
          {open === 0 ? (
            <span className="text-ink2">—</span>
          ) : (
            <span title={c.oldestOpenAt ? `oldest ${formatAge(c.oldestOpenAt, now)}` : undefined}>
              {c.waiting} / {c.running}
            </span>
          )}
        </td>
        <td className="px-2 py-2 text-right tabular-nums">
          {c.medianSec === null ? (
            <span className="text-ink2">—</span>
          ) : (
            formatDuration(c.medianSec)
          )}
        </td>
        <td className="px-2 py-2 text-right tabular-nums">
          {c.weekUsd === null ? <span className="text-ink2">free</span> : formatUsd(c.weekUsd)}
        </td>
        <td className="px-2 py-2 pr-4 text-right tabular-nums">
          {c.withdrawn === 0 ? <span className="text-ink2">—</span> : c.withdrawn}
        </td>
      </tr>
      {c.reasons.length > 0 && (
        <tr>
          <td colSpan={14} className="pr-4 pb-2 pl-6">
            <details className="text-[12px]">
              <summary className="cursor-pointer text-red-600">
                {c.all.failed} failed — {c.reasons.length} reason{c.reasons.length === 1 ? '' : 's'}
              </summary>
              <ul className="mt-1 space-y-0.5">
                {c.reasons.slice(0, 12).map((r) => (
                  <li key={r.reason} className="flex gap-2">
                    <span className="w-8 shrink-0 text-right font-semibold tabular-nums">
                      {r.count}×
                    </span>
                    <span className="min-w-0 break-words text-ink2">{r.reason}</span>
                    <span className="ml-auto shrink-0 text-ink2">
                      last {formatAge(r.lastAt, now)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </td>
        </tr>
      )}
    </>
  );
}

export default async function JobsPage() {
  const sb = createUncachedServiceClient();
  const [clips, homeClips, films, cityFilms, homeFilms, cuts] = await Promise.all([
    readAll(
      (from, to) =>
        sb
          .from('photo_clips')
          .select('status, engine, error, created_at, updated_at, cost_usd')
          .order('id')
          .range(from, to),
      'photo clips',
    ),
    readAll(
      (from, to) =>
        sb
          .from('listing_photo_clips')
          .select('status, engine, error, created_at, updated_at')
          .order('id')
          .range(from, to),
      'home clips',
    ),
    readAll(
      (from, to) =>
        sb
          .from('tour_assemblies')
          .select('status, error, created_at, updated_at, agent_film_id')
          .order('id')
          .range(from, to),
      'community films',
    ),
    readAll(
      (from, to) =>
        sb
          .from('city_tour_assemblies')
          .select('status, error, created_at, updated_at')
          .order('id')
          .range(from, to),
      'city films',
    ),
    readAll(
      (from, to) =>
        sb
          .from('listing_tour_assemblies')
          .select('status, error, created_at, updated_at')
          .order('id')
          .range(from, to),
      'home films',
    ),
    readAll(
      (from, to) =>
        sb
          .from('share_cuts')
          .select('status, error, requested_at, ready_at')
          .order('id')
          .range(from, to),
      'share cuts',
    ),
  ]);

  const now = Date.now();
  const timed = (r: {
    status: string;
    error: string | null;
    created_at: string;
    updated_at: string | null;
    cost_usd?: number | null;
  }): JobRow => ({
    status: r.status,
    error: r.error,
    startedAt: r.created_at,
    endedAt: r.updated_at,
    costUsd: r.cost_usd ?? null,
  });

  const categories: JobCategory[] = [];
  const engines = [...new Set(clips.map((c) => c.engine ?? 'unknown'))].sort(
    (a, b) =>
      clips.filter((c) => c.engine === b).length - clips.filter((c) => c.engine === a).length,
  );
  for (const engine of engines) {
    const e = ENGINES[engine] ?? { label: engine, hint: '' };
    categories.push(
      summarize(
        { key: `clip-${engine}`, group: 'Clips for community and city films', ...e },
        clips.filter((c) => (c.engine ?? 'unknown') === engine).map(timed),
        now,
      ),
    );
  }
  for (const engine of [...new Set(homeClips.map((c) => c.engine ?? 'unknown'))]) {
    const e = ENGINES[engine] ?? { label: engine, hint: '' };
    categories.push(
      summarize(
        { key: `home-clip-${engine}`, group: 'Clips for home films', ...e },
        homeClips.filter((c) => (c.engine ?? 'unknown') === engine).map(timed),
        now,
      ),
    );
  }
  categories.push(
    summarize(
      {
        key: 'film-community',
        group: 'Films',
        label: 'Community films',
        hint: 'clips, narration and music stitched into the film',
      },
      films.filter((f) => !f.agent_film_id).map(timed),
      now,
    ),
    summarize(
      {
        key: 'film-spotlight',
        group: 'Films',
        label: 'Agent Spotlights',
        hint: "an agent's own version of a community film",
      },
      films.filter((f) => f.agent_film_id).map(timed),
      now,
    ),
    summarize(
      { key: 'film-city', group: 'Films', label: 'City films', hint: 'the same, for a city' },
      cityFilms.map(timed),
      now,
    ),
    summarize(
      {
        key: 'film-home',
        group: 'Films',
        label: 'Home films',
        hint: 'one for the web and one for the phone, per home',
      },
      homeFilms.map(timed),
      now,
    ),
    summarize(
      {
        key: 'share-cut',
        group: 'Films',
        label: 'Share cuts',
        hint: 'a film with the mark and closing card, to send as a file',
      },
      cuts.map((c) => ({
        status: c.status,
        error: c.error,
        startedAt: c.requested_at,
        endedAt: c.ready_at,
      })),
      now,
    ),
  );

  const groups = [...new Set(categories.map((c) => c.group))];
  const total = (pick: (c: JobCategory) => Span) =>
    categories.reduce(
      (acc, c) => ({ done: acc.done + pick(c).done, failed: acc.failed + pick(c).failed }),
      { done: 0, failed: 0 },
    );
  const week = total((c) => c.week);
  const day = total((c) => c.day);
  const open = categories.reduce((n, c) => n + c.waiting + c.running, 0);
  const rate = (t: { done: number; failed: number }) =>
    t.done + t.failed === 0 ? '—' : `${((t.done / (t.done + t.failed)) * 100).toFixed(1)}%`;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [
            'Last 24 hours',
            `${rate(day)}`,
            `${day.done.toLocaleString()} done · ${day.failed} failed`,
          ],
          [
            'Last 7 days',
            `${rate(week)}`,
            `${week.done.toLocaleString()} done · ${week.failed} failed`,
          ],
          ['Open right now', String(open), 'waiting or being made'],
          [
            'Paid, 7 days',
            formatUsd(categories.reduce((n, c) => n + (c.weekUsd ?? 0), 0)),
            'billed by the provider',
          ],
        ].map(([label, value, sub]) => (
          <div key={label} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-ink2 text-xs">{label}</div>
            <div className="mt-1 font-semibold text-3xl tabular-nums leading-tight tracking-tight">
              {value}
            </div>
            <div className="mt-0.5 text-muted text-xs">{sub}</div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full border-collapse text-left text-[13px]" style={{ minWidth: 1080 }}>
          <thead className="text-ink2 text-xs">
            <tr>
              <th rowSpan={2} className="px-4 py-2 align-bottom font-medium">
                Kind of job
              </th>
              {['Last 24 hours', 'Last 7 days', 'All time'].map((h) => (
                <th
                  key={h}
                  colSpan={3}
                  className="border-line border-r border-b px-2 py-1.5 text-center font-medium"
                >
                  {h}
                </th>
              ))}
              <th rowSpan={2} className="px-2 py-2 text-right align-bottom font-medium">
                Waiting / being made
              </th>
              <th rowSpan={2} className="px-2 py-2 text-right align-bottom font-medium">
                Takes
              </th>
              <th rowSpan={2} className="px-2 py-2 text-right align-bottom font-medium">
                Paid, 7 d
              </th>
              <th rowSpan={2} className="px-2 py-2 pr-4 text-right align-bottom font-medium">
                Withdrawn
              </th>
            </tr>
            <tr>
              {[0, 1, 2].flatMap((i) =>
                ['Done', 'Failed', 'Success'].map((h) => (
                  <th
                    key={`${i}${h}`}
                    className={`px-2 py-1.5 text-right font-medium ${h === 'Success' ? 'border-line border-r' : ''}`}
                  >
                    {h}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <GroupRows
                key={g}
                name={g}
                categories={categories.filter((c) => c.group === g)}
                now={now}
              />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted text-xs">
        Success = done ÷ (done + failed), counted on the day a job finished. "Takes" is the middle
        time from asked to finished over the last 7 days. A film taken down by hand is "withdrawn"
        and is in neither column. What is waiting, queue by queue, is on the Mac mini tab.
      </p>
    </div>
  );
}

function GroupRows({
  name,
  categories,
  now,
}: { name: string; categories: JobCategory[]; now: number }) {
  return (
    <>
      <tr className="border-line border-y bg-bg/40">
        <td colSpan={14} className="px-4 py-1.5 font-semibold text-[12px]">
          {name}
        </td>
      </tr>
      {categories.map((c) => (
        <CategoryRows key={c.key} c={c} now={now} />
      ))}
    </>
  );
}
