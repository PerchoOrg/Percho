/**
 * /admin/dashboard — what people did in the app (phase586), and where /admin
 * opens (phase603; it was /admin/usage).
 *
 * Owner 2026-12-02: 「这两天开始小范围推广 需要track用户的行为 形成feedback
 * loop」. One screen answers the five questions the launch has: who came and
 * through which link, what a new install did first, which films held them,
 * who came back, and what they looked for that is not there.
 *
 * With a few dozen installs an average says little, so every install is a
 * row, and its row opens what that one person did, line by line.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * reads, since `mobile_events` and `link_clicks` have no policies.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { createServiceClient } from '@/lib/supabase/server';
import {
  type InstallRow,
  USAGE_TIME_ZONE,
  type UsageRow,
  dailyRows,
  dayKey,
  describeEvent,
  filmRows,
  funnel,
  lastDays,
  searchRows,
} from '@/lib/usage/summary';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ReviewList, type ReviewListRow } from './ReviewList';

export const dynamic = 'force-dynamic';

const PAGE = 1000;
/** 60 000 events: far past a small launch, and a bound on one page load. */
const MAX_PAGES = 60;
const WINDOWS = [7, 14, 30];

const paramsSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).catch(14),
  install: z.string().uuid().optional().catch(undefined),
});

/**
 * PostgREST answers at most 1000 rows whatever the range asks for, so every
 * whole-table read is paged. `full` is false when the cap cut it short.
 */
async function readAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<{ rows: T[]; full: boolean }> {
  const rows: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(`${what} read failed: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return { rows, full: true };
  }
  return { rows, full: false };
}

const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

function returned(r: { back: number; of: number } | null): string {
  return r ? `${r.back} of ${r.of}` : '—';
}

function Section({
  title,
  note,
  children,
}: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold text-base">{title}</h2>
      {note ? <p className="text-ink2 text-xs">{note}</p> : null}
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number | React.ReactNode)[][] }) {
  if (rows.length === 0) return <p className="text-ink2 text-sm">Nothing yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b text-ink2 text-xs">
            {head.map((h) => (
              <th key={h} className="px-2 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are rebuilt on every request and never reordered in place
            <tr key={i} className="border-b border-ink2/10">
              {cells.map((c, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a cell's position is its identity
                <td key={j} className="px-2 py-1.5 tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; install?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/dashboard');

  const { days: window, install } = paramsSchema.parse(await searchParams);
  const now = new Date();
  const today = dayKey(now);
  const days = lastDays(window, now);
  // One day earlier than the first row, so its Eastern morning is whole.
  const since = new Date(now.getTime() - (window + 1) * 86_400_000).toISOString();
  const sb = createServiceClient();

  const [events, installsRead, clicks, reviewsRead, timeline] = await Promise.all([
    readAll<UsageRow>(
      (from, to) =>
        sb
          .from('mobile_events')
          .select('install_id, type, at, payload')
          .gte('at', since)
          .order('at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      'events',
    ),
    readAll(
      (from, to) =>
        sb
          .from('mobile_installs')
          .select('install_id, first_at, last_at, events, signed_in')
          .order('first_at', { ascending: false })
          .order('install_id', { ascending: true })
          .range(from, to),
      'installs',
    ),
    readAll(
      (from, to) =>
        sb
          .from('link_clicks')
          .select('source, created_at')
          .gte('created_at', since)
          .order('id', { ascending: true })
          .range(from, to),
      'link clicks',
    ),
    sb
      .from('community_reviews')
      .select(
        'id, rating, dimensions, body, status, updated_at, communities ( name, city, slug ), cities ( name, slug )',
      )
      .order('updated_at', { ascending: false })
      .limit(50),
    install
      ? sb
          .from('mobile_events')
          .select('install_id, type, at, payload')
          .eq('install_id', install)
          .order('at', { ascending: false })
          .order('id', { ascending: false })
          .limit(PAGE)
      : null,
  ]);
  if (timeline?.error) throw new Error(`timeline read failed: ${timeline.error.message}`);
  if (reviewsRead.error) throw new Error(`reviews read failed: ${reviewsRead.error.message}`);

  const reviews: ReviewListRow[] = (reviewsRead.data ?? []).map((r) => {
    const c = r.communities as { name: string; city: string | null; slug: string } | null;
    const city = r.cities as { name: string; slug: string } | null;
    return {
      id: r.id,
      rating: r.rating,
      dimensions:
        r.dimensions && typeof r.dimensions === 'object' && !Array.isArray(r.dimensions)
          ? (r.dimensions as Record<string, unknown>)
          : {},
      body: r.body,
      hidden: r.status === 'rejected',
      dateLabel: dateFormat.format(new Date(r.updated_at)),
      // A review is about a community or a city (phase372), never both.
      place: c
        ? { name: c.name, detail: c.city ?? '', href: `/c/${c.slug}` }
        : city
          ? { name: city.name, detail: 'city page', href: `/watch/city/${city.slug}` }
          : null,
    };
  });

  const installs: InstallRow[] = installsRead.rows.flatMap((r) =>
    r.install_id && r.first_at && r.last_at
      ? [
          {
            install_id: r.install_id,
            first_at: r.first_at,
            last_at: r.last_at,
            events: r.events ?? 0,
            signed_in: r.signed_in ?? false,
          },
        ]
      : [],
  );
  const inWindow = new Set(days);
  const fresh = new Set(
    installs.filter((i) => inWindow.has(dayKey(i.first_at))).map((i) => i.install_id),
  );
  const daily = dailyRows(events.rows, installs, days, today).reverse();
  const films = filmRows(events.rows);
  const searches = searchRows(events.rows);

  const bySource = new Map<string, number>();
  for (const c of clicks.rows) {
    if (!inWindow.has(dayKey(c.created_at))) continue;
    const key = c.source ?? '(no source)';
    bySource.set(key, (bySource.get(key) ?? 0) + 1);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        {WINDOWS.map((n) => (
          <Link
            key={n}
            href={`/admin/dashboard?days=${n}`}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              n === window ? 'border-ink bg-ink text-bg' : 'text-ink2 hover:text-ink'
            }`}
          >
            {n} days
          </Link>
        ))}
        <span className="text-ink2 text-xs">Days are Eastern time.</span>
      </div>
      {events.full ? null : (
        <p className="text-red-600 text-sm">
          More than {MAX_PAGES * PAGE} events in this window — the tables below are cut short. Pick
          a shorter window.
        </p>
      )}

      {install ? (
        <Section
          title={`Install ${install.slice(0, 8)}`}
          note="Newest first, up to 1000 events. Times are the phone's clock."
        >
          <Table
            head={['When', 'What']}
            rows={(timeline?.data ?? []).map((r) => [
              timeFormat.format(new Date(r.at)),
              describeEvent(r),
            ])}
          />
          <Link
            href={`/admin/dashboard?days=${window}`}
            className="text-blue-500 text-sm hover:underline"
          >
            ← All installs
          </Link>
        </Section>
      ) : null}

      <Section
        title="Day by day"
        note="New = first event ever. Back next day / within a week: of that day's new installs, how many opened the app again — blank until those days are over."
      >
        <Table
          head={[
            'Day',
            'Active',
            'New',
            'Back next day',
            'Back within a week',
            'Opens',
            'Median minutes',
            'Film watches',
            'Saves',
            'Shares sent',
          ]}
          rows={daily.map((d) => [
            d.day,
            d.active,
            d.fresh,
            returned(d.nextDay),
            returned(d.week),
            d.opens,
            d.minutes == null ? '—' : d.minutes.toFixed(1),
            d.films,
            d.saves,
            d.shares,
          ])}
        />
      </Section>

      <Section
        title="Where they came from"
        note="Visits to percho.co/app by the ?s= on the link. Link previews are not counted. A visit is a tap on the link, not an install."
      >
        <Table head={['Source', 'Visits']} rows={sources} />
      </Section>

      <Section
        title="What new installs did"
        note={`Installs first seen in these ${window} days, and how many of them ever did each thing.`}
      >
        <Table
          head={['Step', 'Installs']}
          rows={funnel(events.rows, fresh).map((s) => [s.label, s.installs])}
        />
      </Section>

      <Section
        title="Films"
        note="One watch is one stretch in front of a person: a card on top of the feed, or a page open. Share watched is film time that ran, as a part of its length."
      >
        <Table
          head={['Film', 'Watches', 'People', 'Median share watched', 'Watched to the end']}
          rows={films.map((f) => [
            f.filmId,
            f.watches,
            f.installs,
            f.share == null ? '—' : `${Math.round(f.share * 100)}%`,
            f.finished,
          ])}
        />
      </Section>

      <Section
        title="Searches"
        note="Each finished query once per person; the ones that found no city or community come first."
      >
        <Table
          head={['Query', 'People', 'Places found']}
          rows={searches.slice(0, 100).map((s) => [s.q, s.installs, s.places])}
        />
      </Section>

      <Section
        title="Reviews"
        note="Live as soon as they are written. Hide takes one off the page; the writer cannot bring it back."
      >
        <ReviewList rows={reviews} />
      </Section>

      <Section title="Installs" note="Open one to read what that person did, step by step.">
        <Table
          head={['Install', 'First seen', 'Last seen', 'Events', 'Signed in']}
          rows={installs.slice(0, 200).map((i) => [
            <Link
              key={i.install_id}
              href={`/admin/dashboard?days=${window}&install=${i.install_id}`}
              className="font-mono text-blue-500 text-xs hover:underline"
            >
              {i.install_id.slice(0, 8)}
            </Link>,
            timeFormat.format(new Date(i.first_at)),
            timeFormat.format(new Date(i.last_at)),
            i.events,
            i.signed_in ? 'yes' : '',
          ])}
        />
      </Section>
    </div>
  );
}
