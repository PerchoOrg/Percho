/**
 * /admin/dashboard — where /admin opens: how the product is doing (phase608).
 *
 * Owner 2026-12-02: "usage - rename it to be dashboard and need a huge
 * refactor to show all the essential business metrics"; on the mock
 * (`/demos/admin-dashboard-v1`), 2026-12-03: 「看着不错 需要再加dau wau
 * retention active users等基本的 graphs」. The page reads top to bottom as
 * growth (headline figures, DAU / WAU / MAU, retention), what people did
 * (funnel, sources, films, searches, requests), the supply side (agents,
 * what is in the app, film making, the Mac mini), then the detail the old
 * /admin/usage page was: day by day, reviews, every install and its steps.
 *
 * Team devices are left out unless asked for — an install that ever sent an
 * event signed in as an admin agent. With a few dozen installs the team is a
 * third of them, and every film watch in the first days was ours.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * reads, since `mobile_events`, `link_clicks` and `host_*` have no policies.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { activeIn, activeSeries, cohortRows, retentionCurve, share } from '@/lib/usage/growth';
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
} from '@/lib/usage/summary';
import { loadSpend } from '@/lib/worker-hub/activity';
import { REPORT_STALE_SEC } from '@/lib/worker-hub/alerts';
import { formatDuration, formatUsd } from '@/lib/worker-hub/format';
import { reportAgeSec } from '@/lib/worker-hub/report';
import { readHostAlerts, readHostStatus } from '@/lib/worker-hub/status';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AutoRefresh } from './AutoRefresh';
import { ReleaseGap } from './ReleaseGap';
import { ReviewList, type ReviewListRow } from './ReviewList';
import { BRAND_GREEN, SERIES_COLORS } from './chart-colors';
import { ColumnChart, LineChart } from './charts';

export const dynamic = 'force-dynamic';

const PAGE = 1000;
/** 60 000 events: far past a small launch, and a bound on one page load. */
const MAX_PAGES = 60;
const WINDOWS = [7, 30, 90];
const DAY_MS = 86_400_000;

const paramsSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).catch(30),
  team: z.enum(['0', '1']).catch('0'),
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
/** `2026-12-02` → "Dec 2". */
const shortDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);

function returned(r: { back: number; of: number } | null): string {
  return r ? `${r.back} of ${r.of}` : '—';
}

/** A film id as the app sends it, turned into something to read. */
/** Where a request's pin was put (phase625): the community nearest it, else the point. */
function requestPin(r: {
  lat: number | null;
  lng: number | null;
  pin_near: string | null;
}): string {
  if (r.lat === null || r.lng === null) return '';
  return ` · pin near ${r.pin_near ?? `${r.lat.toFixed(3)}, ${r.lng.toFixed(3)}`}`;
}

function filmLabel(id: string, names: Map<string, string>): string {
  const city = id.match(/^(?:area-city:|city\/)(.+)$/)?.[1];
  if (city) {
    const words = city.replace(/-[a-z]{2}$/, '').split('-');
    return `${words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} · city film`;
  }
  return names.get(id) ?? id.slice(0, 8);
}

function Card({
  title,
  note,
  children,
  className = '',
}: { title: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-surface p-4 ${className}`}>
      <h2 className="font-semibold text-[13px]">{title}</h2>
      {note ? <p className="mt-0.5 mb-3 text-muted text-xs">{note}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <div className="text-ink2 text-xs">{label}</div>
      <div className="mt-1 font-semibold text-3xl tabular-nums leading-tight tracking-tight">
        {value}
      </div>
      <div className="mt-0.5 text-muted text-xs">{sub}</div>
    </div>
  );
}

function Pairs({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-[13px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt>{k}</dt>
          <dd className="text-right font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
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

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; team?: string; install?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  const { days: window, team, install } = paramsSchema.parse(await searchParams);
  const showTeam = team === '1';
  const now = new Date();
  const today = dayKey(now);
  const days = lastDays(window, now);
  const before = lastDays(window * 2, now).slice(0, -days.length);
  // Far enough back for the stretch before, and for a 30-day count on its first day.
  const since = new Date(now.getTime() - (window * 2 + 32) * DAY_MS).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const sb = createUncachedServiceClient();
  const href = (over: { days?: number; team?: boolean; install?: string }) => {
    const q = new URLSearchParams({ days: String(over.days ?? window) });
    if (over.team ?? showTeam) q.set('team', '1');
    if (over.install) q.set('install', over.install);
    return `/admin/dashboard?${q}`;
  };

  const agentsRead = await sb.from('agents').select('user_id, is_admin, created_at');
  if (agentsRead.error) throw new Error(`agents read failed: ${agentsRead.error.message}`);
  const agents = agentsRead.data ?? [];
  const adminUsers = agents.filter((a) => a.is_admin).map((a) => a.user_id);

  const [
    eventsRead,
    installsRead,
    teamRead,
    clicks,
    saves,
    buyers,
    searches,
    requests,
    films,
    cuts,
    leads,
    assemblies,
    cityAssemblies,
    homes,
    communities,
    clipsReady,
    clipsFailed,
    spend,
    host,
    incidents,
    reviewsRead,
    timeline,
  ] = await Promise.all([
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
    // Every event an admin agent ever sent while signed in names a team device.
    readAll(
      (from, to) =>
        sb
          .from('mobile_events')
          .select('install_id')
          .in('user_id', adminUsers.length ? adminUsers : ['00000000-0000-0000-0000-000000000000'])
          .order('id', { ascending: true })
          .range(from, to),
      'team devices',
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
    readAll(
      (from, to) =>
        sb
          .from('saved_communities')
          .select('user_id, created_at')
          .gte('created_at', since)
          .order('created_at', { ascending: true })
          .range(from, to),
      'saves',
    ),
    sb.from('buyers').select('user_id, created_at').order('created_at', { ascending: true }),
    readAll(
      (from, to) =>
        sb
          .from('search_log')
          .select('q, cities, communities, created_at')
          .gte('created_at', new Date(now.getTime() - window * DAY_MS).toISOString())
          .order('id', { ascending: true })
          .range(from, to),
      'searches',
    ),
    sb
      .from('community_requests')
      .select('q, place_name, community_id, lat, lng, pin_near, created_at')
      .order('created_at', { ascending: false })
      .limit(6),
    sb.from('agent_films').select('status'),
    sb.from('share_cuts').select('id', { count: 'exact', head: true }).eq('status', 'ready'),
    sb.from('leads').select('id', { count: 'exact', head: true }),
    sb
      .from('tour_assemblies')
      .select('community_id, status, error, updated_at')
      .order('updated_at', { ascending: true })
      .limit(1000),
    sb
      .from('city_tour_assemblies')
      .select('city_id, status, updated_at')
      .order('updated_at', { ascending: true })
      .limit(1000),
    sb.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    sb.from('communities').select('id', { count: 'estimated', head: true }),
    sb
      .from('photo_clips')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'ready')
      .gte('updated_at', weekAgo),
    sb
      .from('photo_clips')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'failed')
      .gte('updated_at', weekAgo),
    loadSpend().catch(() => null),
    readHostStatus().catch(() => null),
    readHostAlerts().catch(() => []),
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
  // A failed read must not draw as a zero.
  for (const [what, r] of Object.entries({
    buyers,
    requests,
    films,
    cuts,
    leads,
    assemblies,
    cityAssemblies,
    homes,
    communities,
    clipsReady,
    clipsFailed,
  })) {
    if (r.error) throw new Error(`${what} read failed: ${r.error.message}`);
  }

  // ── who counts ────────────────────────────────────────────────────────
  const teamInstalls = new Set(teamRead.rows.map((r) => r.install_id));
  const teamUsers = new Set(adminUsers);
  const counted = (id: string) => showTeam || !teamInstalls.has(id);
  const events = eventsRead.rows.filter((r) => counted(r.install_id));
  const allInstalls: InstallRow[] = installsRead.rows.flatMap((r) =>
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
  const installs = allInstalls.filter((i) => counted(i.install_id));
  const inWindow = new Set(days);
  const inBefore = new Set(before);
  const within = (iso: string, set: Set<string>) => set.has(dayKey(iso));

  // ── growth ────────────────────────────────────────────────────────────
  const daily = dailyRows(events, installs, days, today);
  const series = activeSeries(events, days);
  const latest = series.at(-1);
  const fresh = new Set(
    installs.filter((i) => within(i.first_at, inWindow)).map((i) => i.install_id),
  );
  const freshBefore = installs.filter((i) => within(i.first_at, inBefore)).length;
  const sum = (key: 'films' | 'shares') => daily.reduce((n, d) => n + d[key], 0);
  const countBefore = (type: string) =>
    events.filter((r) => r.type === type && within(r.at, inBefore)).length;
  const nextDay = daily.reduce(
    (acc, d) => (d.nextDay ? { back: acc.back + d.nextDay.back, of: acc.of + d.nextDay.of } : acc),
    { back: 0, of: 0 },
  );
  const savesCounted = saves.rows.filter(
    (s) => showTeam || !s.user_id || !teamUsers.has(s.user_id),
  );
  const buyersCounted = (buyers.data ?? []).filter((b) => showTeam || !teamUsers.has(b.user_id));
  // Retention needs every day since a person installed, so only people whose
  // first day is inside what was read.
  const known = installs.filter((i) => i.first_at > since);
  const retention = retentionCurve(events, known, today, 14);
  const cohorts = cohortRows(events, known, today);

  // ── what people did ───────────────────────────────────────────────────
  const windowEvents = events.filter((r) => within(r.at, inWindow));
  const steps = funnel(windowEvents, fresh);
  const watched = filmRows(windowEvents).slice(0, 7);
  const filmIds = watched.map((f) => f.filmId).filter((id) => /^[0-9a-f-]{36}$/.test(id));
  const names = new Map<string, string>();
  if (filmIds.length > 0) {
    const [c, l] = await Promise.all([
      sb.from('communities').select('id, name, city').in('id', filmIds),
      sb.from('listings').select('id, address').in('id', filmIds),
    ]);
    for (const r of c.data ?? []) names.set(r.id, r.city ? `${r.name} · ${r.city}` : r.name);
    for (const r of l.data ?? []) names.set(r.id, `${r.address} · home`);
  }
  const bySource = new Map<string, number>();
  for (const c of clicks.rows) {
    if (!within(c.created_at, inWindow)) continue;
    const key = c.source ?? '(no name on the link)';
    bySource.set(key, (bySource.get(key) ?? 0) + 1);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const empty = new Map<string, number>();
  let emptyCount = 0;
  for (const s of searches.rows) {
    if (s.cities + s.communities > 0) continue;
    emptyCount += 1;
    const q = s.q.trim().toLowerCase();
    empty.set(q, (empty.get(q) ?? 0) + 1);
  }
  const emptyTop = [...empty.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  // ── supply ────────────────────────────────────────────────────────────
  const lastCut = new Map<string, { status: string; error: string | null }>();
  for (const a of assemblies.data ?? []) {
    if (a.community_id) lastCut.set(a.community_id, { status: a.status, error: a.error });
  }
  const live = [...lastCut.values()].filter((c) => c.status === 'ready').length;
  const withdrawn = [...lastCut.values()].filter(
    (c) => c.status !== 'ready' && /^(withdrawn|pulled)/i.test(c.error ?? ''),
  ).length;
  const cityLive = new Set(
    (cityAssemblies.data ?? []).filter((a) => a.status === 'ready').map((a) => a.city_id),
  ).size;
  const cutThisWeek =
    (assemblies.data ?? []).filter((a) => a.status === 'ready' && a.updated_at > weekAgo).length +
    (cityAssemblies.data ?? []).filter((a) => a.status === 'ready' && a.updated_at > weekAgo)
      .length;
  const made = clipsReady.count ?? 0;
  const failed = clipsFailed.count ?? 0;
  const spotlights = films.data ?? [];
  const hostAge = reportAgeSec(host?.reportedAt ?? null, now.getTime());
  const daemons = (host?.report.processes ?? []).filter((p) => p.installed && !p.schedule);
  const openIncidents = incidents.filter((i) => !i.closedAt);
  const macOk = host !== null && hostAge !== null && hostAge <= REPORT_STALE_SEC;

  // Every review still waiting, however old, ahead of the newest 50: one
  // nobody has read must not scroll out of the list.
  const waitingRead = await sb
    .from('community_reviews')
    .select(
      'id, rating, dimensions, body, status, updated_at, communities ( name, city, slug ), cities ( name, slug )',
    )
    .eq('status', 'pending')
    .order('updated_at', { ascending: true })
    .limit(100);
  if (waitingRead.error) throw new Error(`reviews read failed: ${waitingRead.error.message}`);
  const waitingReviews = (waitingRead.data ?? []).length;

  // The store app against main (phase671), as the Mac last checked it.
  const releaseRead = await sb
    .from('app_release_status')
    .select(
      'runtime, build_label, update_message, published_at, exact, main_commit, files_behind, behind, checked_at',
    );
  if (releaseRead.error)
    throw new Error(`release status read failed: ${releaseRead.error.message}`);
  const reviewRows = [
    ...(waitingRead.data ?? []),
    ...(reviewsRead.data ?? []).filter((r) => r.status !== 'pending'),
  ];

  const reviews: ReviewListRow[] = reviewRows.map((r) => {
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
      waiting: r.status === 'pending',
      dateLabel: dateFormat.format(new Date(r.updated_at)),
      // A review is about a community or a city (phase372), never both.
      place: c
        ? { name: c.name, detail: c.city ?? '', href: `/c/${c.slug}` }
        : city
          ? { name: city.name, detail: 'city page', href: `/watch/city/${city.slug}` }
          : null,
    };
  });

  const was = (n: number) => `was ${n} in the ${window} days before`;
  const labels = days.map(shortDay);
  const funnelTop = Math.max(1, steps[0]?.installs ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {WINDOWS.map((n) => (
          <Link
            key={n}
            href={href({ days: n })}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              n === window
                ? 'border-green bg-green text-white'
                : 'bg-surface text-ink2 hover:text-ink'
            }`}
          >
            {n} days
          </Link>
        ))}
        <span className="text-muted text-xs">Days are Eastern time.</span>
        <AutoRefresh />
        <Link
          href={href({ team: !showTeam })}
          className="ml-auto flex items-center gap-2 text-ink2 text-xs"
        >
          Team devices {showTeam ? 'shown' : 'hidden'} ({teamInstalls.size})
          <span
            className={`relative block h-5 w-9 rounded-full transition ${showTeam ? 'bg-line-strong' : ''}`}
            style={showTeam ? undefined : { background: BRAND_GREEN }}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                showTeam ? 'left-0.5' : 'left-[18px]'
              }`}
            />
          </span>
        </Link>
      </div>
      {eventsRead.full ? null : (
        <p className="text-red-600 text-sm">
          More than {MAX_PAGES * PAGE} events in this stretch — the figures below are cut short.
          Pick a shorter one.
        </p>
      )}

      {install ? (
        <Card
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
          <Link href={href({})} className="mt-2 inline-block text-green text-sm hover:underline">
            ← Back to the dashboard
          </Link>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Tile label="New installs" value={fresh.size} sub={was(freshBefore)} />
        <Tile
          label="Active people"
          value={activeIn(events, days)}
          sub={was(activeIn(events, before))}
        />
        <Tile label="Active today" value={latest?.dau ?? 0} sub="DAU — any use today" />
        <Tile label="Active this week" value={latest?.wau ?? 0} sub="WAU — the last 7 days" />
        <Tile
          label="Came back next day"
          value={pct(share(nextDay.back, nextDay.of))}
          sub={`${nextDay.back} of ${nextDay.of} new installs whose next day is over`}
        />
        <Tile label="Film watches" value={sum('films')} sub={was(countBefore('film_watch'))} />
        <Tile
          label="Places saved"
          value={savesCounted.filter((s) => within(s.created_at, inWindow)).length}
          sub={was(savesCounted.filter((s) => within(s.created_at, inBefore)).length)}
        />
        <Tile
          label="Sign-ups"
          value={buyersCounted.filter((b) => within(b.created_at, inWindow)).length}
          sub={`${buyersCounted.length} accounts in all`}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card
          title="Active people"
          note="DAU: used the app that day. WAU: on any of the 7 days ending that day. MAU: any of the 30."
        >
          <LineChart
            title="Daily, weekly and monthly active people"
            labels={labels}
            series={[
              { name: 'DAU', color: SERIES_COLORS[0], values: series.map((p) => p.dau) },
              { name: 'WAU', color: SERIES_COLORS[1], values: series.map((p) => p.wau) },
              { name: 'MAU', color: SERIES_COLORS[2], values: series.map((p) => p.mau) },
            ]}
          />
        </Card>
        <Card
          title="Retention"
          note="Of everyone who installed, the share who used the app again exactly N days later. A day counts once it is over for that person."
        >
          {retention.length > 1 ? (
            <LineChart
              title="Share of installs active N days after installing"
              labels={retention.map((p) => `Day ${p.day}`)}
              max={100}
              unit="%"
              series={[
                {
                  name: 'Came back',
                  color: BRAND_GREEN,
                  values: retention.map((p) => (p.back / p.of) * 100),
                },
              ]}
            />
          ) : (
            <p className="text-ink2 text-sm">Nobody's first day is over yet.</p>
          )}
          {retention.length > 1 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-ink2 text-xs">
              {[1, 3, 7, 14].map((n) => {
                const p = retention.find((r) => r.day === n);
                return p ? (
                  <span key={n}>
                    Day {n}{' '}
                    <span className="font-semibold text-ink tabular-nums">
                      {pct(share(p.back, p.of))}
                    </span>{' '}
                    ({p.back} of {p.of})
                  </span>
                ) : null;
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="New installs" note={`Each day, last ${window} days`}>
          <ColumnChart points={daily.map((d) => ({ label: shortDay(d.day), value: d.fresh }))} />
        </Card>
        <Card title="Film watches" note={`Each day, last ${window} days`}>
          <ColumnChart points={daily.map((d) => ({ label: shortDay(d.day), value: d.films }))} />
        </Card>
        <Card
          title="Who stays, by the week they installed"
          note="Used the app during their 1st, 2nd, 3rd, 4th week after installing"
        >
          {cohorts.length === 0 ? (
            <p className="text-ink2 text-sm">Nothing yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-muted">
                  <th className="py-1 pr-2 font-medium">Week of</th>
                  <th className="py-1 pr-2 text-right font-medium">People</th>
                  {[1, 2, 3, 4].map((w) => (
                    <th key={w} className="px-1 py-1 text-center font-medium">
                      Wk {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((c) => (
                  <tr key={c.week}>
                    <td className="py-0.5 pr-2">{shortDay(c.week)}</td>
                    <td className="py-0.5 pr-2 text-right tabular-nums">{c.size}</td>
                    {c.weeks.map((cell, w) => {
                      const s = cell ? cell.back / cell.of : 0;
                      return (
                        <td
                          // biome-ignore lint/suspicious/noArrayIndexKey: the column is the week number
                          key={w}
                          className="p-0.5 text-center tabular-nums"
                          title={cell ? `${cell.back} of ${cell.of}` : 'not over yet'}
                        >
                          <span
                            className={`block rounded px-1 py-1 ${s > 0.5 ? 'text-white' : ''}`}
                            style={
                              cell
                                ? { background: `rgba(14, 69, 52, ${0.08 + s * 0.85})` }
                                : undefined
                            }
                          >
                            {cell ? pct(s) : '·'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]">
        <Card
          title="What new people did"
          note={`The ${fresh.size} installs first seen in these ${window} days, and how many ever did each thing`}
        >
          <div className="space-y-1.5">
            {steps.map((s) => (
              <div
                key={s.label}
                className="grid grid-cols-[minmax(0,13rem)_1fr_2rem] items-center gap-2.5 text-[13px]"
              >
                <span className="truncate">{s.label}</span>
                <span className="h-3.5 overflow-hidden rounded bg-bg">
                  <span
                    className="block h-full rounded"
                    style={{
                      width: `${(s.installs / funnelTop) * 100}%`,
                      background: BRAND_GREEN,
                    }}
                  />
                </span>
                <span className="text-right font-semibold tabular-nums">{s.installs}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card
          title="Where they came from"
          note="Taps on percho.co/app links, by the name on the link (?s=). A tap is not an install; link previews are not counted."
        >
          <Table head={['Link', 'Taps']} rows={sources} />
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card
          title="Films people watched"
          note="Share watched: how much of the film played, for the middle viewer"
        >
          <Table
            head={['Film', 'Watches', 'People', 'Share watched']}
            rows={watched.map((f) => [
              filmLabel(f.filmId, names),
              f.watches,
              f.installs,
              pct(f.share),
            ])}
          />
        </Card>
        <Card
          title="Searches that found nothing"
          note={`${emptyCount} of ${searches.rows.length} searches in these ${window} days. The team's are in here — a search carries no device.`}
        >
          <Table head={['Typed', 'Times']} rows={emptyTop} />
        </Card>
        <Card title="Places people asked for" note='Taps on "Request" after an empty search'>
          <Table
            head={['Asked for', 'When']}
            rows={(requests.data ?? []).map((r) => [
              r.place_name ?? `"${r.q}"${requestPin(r)}`,
              `${dateFormat.format(new Date(r.created_at))}${r.community_id ? ' · matched' : ''}`,
            ])}
          />
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card title="Agents" note="The supply side of the launch">
          <Pairs
            rows={[
              ['Agents signed up', agents.length],
              [
                `New in ${window} days`,
                agents.filter((a) => within(a.created_at, inWindow)).length,
              ],
              ['Spotlights live', spotlights.filter((f) => f.status === 'live').length],
              ['Spotlights in progress', spotlights.filter((f) => f.status !== 'live').length],
              ['Videos made to share as a file', cuts.count ?? 0],
              ['Leads sent to agents', leads.count ?? 0],
            ]}
          />
        </Card>
        <Card title="What is in the app" note="Places and homes a buyer can open">
          <Pairs
            rows={[
              ['Communities with a film', live],
              ['Withdrawn, waiting for footage', withdrawn],
              ['Cities with a film', cityLive],
              ['Homes for sale', homes.count ?? 0],
              ['Communities on the map', (communities.count ?? 0).toLocaleString()],
            ]}
          />
        </Card>
        <Card
          title="Film making · 7 days"
          note={
            <span className={failed > made * 0.05 ? 'text-red-600' : 'text-emerald-700'}>
              ● {failed > made * 0.05 ? 'Failing more than usual' : 'Healthy'}
            </span>
          }
        >
          <Pairs
            rows={[
              ['Films cut', cutThisWeek],
              ['Clips made', made.toLocaleString()],
              ['Clips that failed', `${failed} · ${pct(share(failed, made + failed))}`],
              ['Paid clips (Seedance)', spend ? formatUsd(spend.last7d) : '—'],
            ]}
          />
        </Card>
        <Card
          title="Mac mini"
          note={
            <span
              className={macOk && openIncidents.length === 0 ? 'text-emerald-700' : 'text-red-600'}
            >
              ●{' '}
              {host === null || hostAge === null
                ? 'No report'
                : !macOk
                  ? `Quiet for ${formatDuration(hostAge)}`
                  : openIncidents.length > 0
                    ? (openIncidents[0]?.title ?? 'A problem is open')
                    : `Online · heard from ${formatDuration(hostAge)} ago`}
            </span>
          }
        >
          <Pairs
            rows={[
              [
                'Services running',
                host ? `${daemons.filter((p) => p.running).length} of ${daemons.length}` : '—',
              ],
              ['Up for', host ? formatDuration(host.report.system.uptimeSec) : '—'],
              [
                'Disk used',
                host?.report.system.disk ? pct(host.report.system.disk.usedPct / 100) : '—',
              ],
              ['Problems open', openIncidents.length],
            ]}
          />
          <Link
            href="/admin/pipeline/worker-health"
            className="mt-2 inline-block text-ink2 text-xs underline-offset-2 hover:underline"
          >
            Every service →
          </Link>
        </Card>
      </div>

      <Section
        title="Store app vs main"
        note="The dev build on your phone runs main. Store users run their build's last OTA — what main has that they don't is listed here until the next OTA."
      >
        <ReleaseGap rows={releaseRead.data ?? []} now={now.getTime()} />
      </Section>

      <Section
        title="Reviews"
        note={`${waitingReviews} waiting. A review is shown to nobody until it is approved here. Hide takes one off the page; the writer cannot bring it back.`}
      >
        <ReviewList rows={reviews} />
      </Section>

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
            'Shares sent',
          ]}
          rows={[...daily]
            .reverse()
            .map((d) => [
              d.day,
              d.active,
              d.fresh,
              returned(d.nextDay),
              returned(d.week),
              d.opens,
              d.minutes == null ? '—' : d.minutes.toFixed(1),
              d.films,
              d.shares,
            ])}
        />
      </Section>

      <Section title="Installs" note="Open one to read what that person did, step by step.">
        <Table
          head={['Install', 'First seen', 'Last seen', 'Events', 'Signed in', '']}
          rows={installs.slice(0, 200).map((i) => [
            <Link
              key={i.install_id}
              href={href({ install: i.install_id })}
              className="font-mono text-green text-xs hover:underline"
            >
              {i.install_id.slice(0, 8)}
            </Link>,
            timeFormat.format(new Date(i.first_at)),
            timeFormat.format(new Date(i.last_at)),
            i.events,
            i.signed_in ? 'yes' : '',
            teamInstalls.has(i.install_id) ? 'team' : '',
          ])}
        />
      </Section>
    </div>
  );
}
