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
 * phase1038 (owner 2026-12-13, 「全做」 on a review of this page against what
 * had shipped since): what waits on someone (storyboards, feedback,
 * reviews) under the headline figures; Community Picks, homes
 * looked up, question answers, app builds and the taps the app recorded but
 * the page never showed; the website's own visits (`site_views`) apart from
 * the links handed out; the pipeline's spend from the Mac's ledgers
 * (`spend_daily`) — and since phase1041 Google's own billed figures
 * (`cloud_costs`) in place of the ledger estimate wherever Google has them. A film counts as in the app only when it is on show — an
 * off-air cut waiting for review is not (`isOffAir`). Leads (none ever) and
 * the communities-on-the-map count went.
 *
 * phase1283 (owner 2026-12-25: 「Searches that found nothing 很久都没变了
 * 我需要知道最新的 最多的 以及我能做的」): that card counted every half-typed
 * word in `search_log`, the team's test runs with them, so December 1's
 * "roswell" led it for good. It reads the app's own `search` events now, by
 * person, latest or most first, asks again whether each place has a film
 * today, and says what can be done about the ones that have not.
 *
 * The team is left out unless asked for: phones an admin or a demo account
 * ever signed in on, and since phase1606 (owner 2026-12-31: 「把simulator做的
 * 测试不要算进去」) the simulators the app is tested in, signed in or not
 * (`readTeam`, the same as /admin/people). With a few dozen installs they are
 * more than half of them.
 *
 * "An install" is a phone since phase1079: every read takes `person_id` under
 * the name `install_id` — the keychain's device id where the build sends one,
 * else the install's own — so a phone that reinstalls stays one person, and
 * one admin sign-in marks the phone, not the install that had it.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * reads, since `mobile_events`, `link_clicks` and `host_*` have no policies.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { areaPlaceLink, areaPlaces } from '@/lib/cities/area-places';
import { fetchCommunityListCards } from '@/lib/communities/list';
import type { NamedPlace } from '@/lib/listings/place-match';
import { resolveSearchPlace } from '@/lib/listings/search-place';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { type CloudBudget, cloudByDay, monthToDate } from '@/lib/spend/cloud-costs';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import {
  type SiteRow,
  isSiteButton,
  questionRows,
  siteSummary,
  taps,
  versionRows,
} from '@/lib/usage/activity';
import { agentFunnel, agentSteps } from '@/lib/usage/agents';
import { activeIn, activeSeries, cohortRows, retentionCurve, share } from '@/lib/usage/growth';
import { readTeam } from '@/lib/usage/people-read';
import { type SearchAnswer, answerFromFilms, answerFromPlace } from '@/lib/usage/search-answers';
import {
  type InstallRow,
  USAGE_TIME_ZONE,
  type UsageRow,
  dailyRows,
  dayKey,
  describeEvent,
  emptySearches,
  filmRows,
  funnel,
  lastDays,
  skimSummary,
} from '@/lib/usage/summary';
import { REPORT_STALE_SEC } from '@/lib/worker-hub/alerts';
import { formatDuration, formatUsd } from '@/lib/worker-hub/format';
import { reportAgeSec } from '@/lib/worker-hub/report';
import { readHostAlerts, readHostStatus } from '@/lib/worker-hub/status';
import { mobileSearchQuerySchema } from '@/lib/zod/mobile-search';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AppErrors } from './AppErrors';
import { AutoRefresh } from './AutoRefresh';
import { ReleaseGap } from './ReleaseGap';
import { ReviewList, type ReviewListRow } from './ReviewList';
import { SiteHealth } from './SiteHealth';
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
  searches: z.enum(['latest', 'most']).catch('latest'),
});

/** Searches the card lists: each asks the communities table what it names. */
const SEARCHES_SHOWN = 10;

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
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  claude: 'Claude',
  'google-maps': 'Google Maps',
};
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

/** Where a search that found nothing stands today, and what the owner can do about it. */
function searchCells(
  a: Exclude<SearchAnswer, { kind: 'found' | 'school' }>,
): [string, React.ReactNode] {
  switch (a.kind) {
    case 'near':
      return [`Perhaps ${a.name}, which has a film`, 'Nothing'];
    case 'address':
      return ['A home’s address', 'Nothing: the app looks addresses up'];
    case 'listing_number':
      return ['A listing number', 'Nothing: search finds the home if it is on Percho'];
    case 'several':
      return ['Several communities carry this name', 'Nothing until one is asked for'];
    case 'unknown':
      return ['Not a place Percho knows', 'Nothing yet'];
    case 'no_film': {
      if (!a.board) return [`${a.name}: no film`, 'Have its film made'];
      if (a.board.state !== 'review' && a.board.state !== 'watch')
        return [`${a.name}: film being made`, 'Nothing: it is on its way'];
      const [stands, act] =
        a.board.state === 'review'
          ? ['storyboard waiting', 'Review the storyboard']
          : ['film waiting', 'Watch the film'];
      return [
        `${a.name}: ${stands}`,
        <Link
          key={a.board.id}
          href={`/review/${a.board.id}`}
          className="text-green hover:underline"
        >
          {act}
        </Link>,
      ];
    }
  }
}

function filmLabel(id: string, names: Map<string, string>): string {
  const city = id.match(/^(?:area-city:|city\/)(.+)$/)?.[1];
  if (city) {
    const words = city.replace(/-[a-z]{2}$/, '').split('-');
    return `${words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} · city film`;
  }
  return names.get(id) ?? id.slice(0, 8);
}

type Cut = {
  place: string | null;
  status: string;
  error: string | null;
  created_at: string;
  updated_at: string | null;
};

/**
 * Where each place's films stand. On show: a ready cut that is not off air
 * (the app plays the newest of those). Withdrawn: none on show and the newest
 * cut taken down by the owner. Waiting: a ready off-air cut newer than what
 * is on show — a board still in review or rendering. Putting a cut on show dates it
 * then (`film-review live`), so `created_at` in the week is "went on show
 * this week".
 */
function filmState(cuts: readonly Cut[], weekAgo: string) {
  const byPlace = new Map<string, Cut[]>();
  for (const c of cuts) {
    if (c.place) byPlace.set(c.place, [...(byPlace.get(c.place) ?? []), c]);
  }
  let onShow = 0;
  let withdrawn = 0;
  let waiting = 0;
  let firstThisWeek = 0;
  let shownThisWeek = 0;
  let offAirThisWeek = 0;
  for (const list of byPlace.values()) {
    const shown = list
      .filter((c) => c.status === 'ready' && !isOffAir(c.created_at))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const newest = [...list].sort((a, b) =>
      (a.updated_at ?? a.created_at).localeCompare(b.updated_at ?? b.created_at),
    );
    const latest = shown.at(-1);
    if (latest) onShow += 1;
    else if (/^(withdrawn|pulled)/i.test(newest.at(-1)?.error ?? '')) withdrawn += 1;
    if (shown[0] && shown[0].created_at > weekAgo) firstThisWeek += 1;
    shownThisWeek += shown.filter((c) => c.created_at > weekAgo).length;
    const offAir = list.filter((c) => c.status === 'ready' && isOffAir(c.created_at));
    offAirThisWeek += offAir.filter((c) => (c.updated_at ?? '') > weekAgo).length;
    const since = latest?.created_at ?? '';
    if (offAir.some((c) => (c.updated_at ?? '') > since)) waiting += 1;
  }
  return { onShow, withdrawn, waiting, firstThisWeek, shownThisWeek, offAirThisWeek };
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

function Waiting({
  href,
  n,
  what,
  note,
  quiet = false,
}: { href: string; n: number; what: string; note?: string; quiet?: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 hover:border-line-strong ${
        n > 0 && !quiet ? 'border-green/40 bg-surface' : 'bg-surface text-ink2'
      }`}
    >
      <span className="font-semibold tabular-nums">{n}</span> {what}
      {note ? <span className="text-muted"> · {note}</span> : null}
    </Link>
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
    <dl className="grid grid-cols-[1fr_auto] content-start gap-x-3 gap-y-1.5 text-[13px]">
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
  searchParams: Promise<{ days?: string; team?: string; install?: string; searches?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  const {
    days: window,
    team,
    install,
    searches: searchOrder,
  } = paramsSchema.parse(await searchParams);
  const showTeam = team === '1';
  const now = new Date();
  const today = dayKey(now);
  const days = lastDays(window, now);
  const before = lastDays(window * 2, now).slice(0, -days.length);
  // Far enough back for the stretch before, and for a 30-day count on its first day.
  const since = new Date(now.getTime() - (window * 2 + 32) * DAY_MS).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const sb = createUncachedServiceClient();
  const href = (over: {
    days?: number;
    team?: boolean;
    install?: string;
    searches?: 'latest' | 'most';
  }) => {
    const q = new URLSearchParams({ days: String(over.days ?? window) });
    if (over.team ?? showTeam) q.set('team', '1');
    if (over.install) q.set('install', over.install);
    if ((over.searches ?? searchOrder) === 'most') q.set('searches', 'most');
    return `/admin/dashboard?${q}`;
  };

  const agentsRead = await sb
    .from('agents')
    .select('id, user_id, slug, name, brokerage, created_at');
  if (agentsRead.error) throw new Error(`agents read failed: ${agentsRead.error.message}`);
  const agents = agentsRead.data ?? [];
  const windowStart = new Date(now.getTime() - window * DAY_MS).toISOString();
  // Spend reads cover this month as well as the window, for the month's totals.
  const monthStart = `${today.slice(0, 8)}01`;
  const spendFrom = [days[0] ?? today, monthStart].sort()[0] ?? today;

  const [
    eventsRead,
    installsRead,
    ours,
    clicks,
    saves,
    buyers,
    filmedCommunities,
    cityNames,
    requests,
    films,
    cuts,
    assemblies,
    cityAssemblies,
    homes,
    clipsReady,
    clipsFailed,
    host,
    incidents,
    reviewsRead,
    timeline,
    boards,
    picks,
    pickReactions,
    pickFollows,
    lookups,
    feedbackOpen,
    spendRead,
    seedance,
    siteRead,
    cloudRead,
    agentShares,
    agentViews,
    agentTaps,
  ] = await Promise.all([
    readAll<UsageRow>(
      (from, to) =>
        sb
          .from('mobile_events')
          .select('install_id:person_id, type, at, payload')
          .gte('at', since)
          // One per request the app makes; Site health reads them itself (phase1054).
          .neq('type', 'timing')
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
    readTeam(sb),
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
    fetchCommunityListCards(),
    sb.from('cities').select('id, name, state'),
    sb
      .from('community_requests')
      .select('q, place_name, community_id, lat, lng, pin_near, created_at')
      .order('created_at', { ascending: false })
      .limit(6),
    sb.from('agent_films').select('agent_id, status'),
    sb.from('share_cuts').select('id', { count: 'exact', head: true }).eq('status', 'ready'),
    // Every cut, paged: a place's film is its newest ready cut on show, and
    // the newest are the ones a capped read would drop.
    readAll(
      (from, to) =>
        sb
          .from('tour_assemblies')
          .select('community_id, status, error, created_at, updated_at')
          .order('id', { ascending: true })
          .range(from, to),
      'community cuts',
    ),
    readAll(
      (from, to) =>
        sb
          .from('city_tour_assemblies')
          .select('city_id, status, error, created_at, updated_at')
          .order('id', { ascending: true })
          .range(from, to),
      'city cuts',
    ),
    sb.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'active'),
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
          .select('install_id:person_id, type, at, payload')
          .eq('person_id', install)
          .order('at', { ascending: false })
          .order('id', { ascending: false })
          .limit(PAGE)
      : null,
    // Paged: past a thousand boards a capped read said 3 to review of 58 (phase1283).
    readAll(
      (from, to) =>
        sb
          .from('film_boards')
          .select('id, state, community_id, city_id, created_at')
          .neq('state', 'closed')
          .order('id', { ascending: true })
          .range(from, to),
      'boards',
    ),
    sb
      .from('community_picks')
      .select('id, agent_id, draft, sent_at, opened_at, closed_at, watch_new, created_at'),
    sb.from('community_pick_reactions').select('pick_id, verdict, watched_at, opened_homes'),
    sb.from('community_pick_follows').select('pick_id'),
    sb
      .from('address_lookups')
      .select('user_id, community_id, filmed, q, address, created_at')
      .gte('created_at', windowStart)
      .order('created_at', { ascending: false })
      .limit(500),
    sb.from('app_feedback').select('kind, created_at').is('handled_at', null),
    sb
      .from('spend_daily')
      .select('day, provider, item, calls, failed, unpriced, usd, updated_at')
      .gte('day', spendFrom)
      .limit(5000),
    readAll(
      (from, to) =>
        sb
          .from('photo_clips')
          .select('cost_usd, created_at')
          .gte('created_at', `${spendFrom}T00:00:00-05:00`)
          .not('cost_usd', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      'Seedance clips',
    ),
    readAll<SiteRow>(
      (from, to) =>
        sb
          .from('site_views')
          .select('at, path, visit, referrer, source, phone')
          .gte('at', windowStart)
          .order('id', { ascending: true })
          .range(from, to),
      'site views',
    ),
    // A few messages a day per budget: four months is a few thousand rows.
    sb
      .from('cloud_costs')
      .select('budget, cost_mtd, currency, period_start, published_at')
      .gte('published_at', new Date(now.getTime() - 120 * DAY_MS).toISOString())
      .order('published_at', { ascending: true })
      .limit(5000),
    // "Agents, one by one" is of all time, not the window: every film sent
    // from the app by someone signed in, and every view and App Store tap
    // that came through an agent's link.
    readAll(
      (from, to) =>
        sb
          .from('mobile_events')
          .select('user_id')
          .eq('type', 'share_sent')
          .not('user_id', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      'agent shares',
    ),
    readAll(
      (from, to) =>
        sb
          .from('site_views')
          .select('source')
          .like('source', 'share-%')
          .order('id', { ascending: true })
          .range(from, to),
      'agent link views',
    ),
    readAll(
      (from, to) =>
        sb
          .from('link_clicks')
          .select('source')
          .or('source.like.share-%,source.like.video-%')
          .order('id', { ascending: true })
          .range(from, to),
      'agent link taps',
    ),
  ]);
  if (timeline?.error) throw new Error(`timeline read failed: ${timeline.error.message}`);
  if (reviewsRead.error) throw new Error(`reviews read failed: ${reviewsRead.error.message}`);
  // A failed read must not draw as a zero.
  for (const [what, r] of Object.entries({
    buyers,
    cityNames,
    requests,
    films,
    cuts,
    homes,
    clipsReady,
    clipsFailed,
    picks,
    pickReactions,
    pickFollows,
    lookups,
    feedbackOpen,
    spendRead,
    cloudRead,
  })) {
    if (r.error) throw new Error(`${what} read failed: ${r.error.message}`);
  }

  // ── who counts ────────────────────────────────────────────────────────
  const teamAgents = new Set(agents.filter((a) => ours.users.has(a.user_id)).map((a) => a.id));
  const counted = (id: string) => showTeam || !ours.phones.has(id);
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
    (s) => showTeam || !s.user_id || !ours.users.has(s.user_id),
  );
  const buyersCounted = (buyers.data ?? []).filter((b) => showTeam || !ours.users.has(b.user_id));
  // Retention needs every day since a person installed, so only people whose
  // first day is inside what was read.
  const known = installs.filter((i) => i.first_at > since);
  const retention = retentionCurve(events, known, today, 14);
  const cohorts = cohortRows(events, known, today);

  // ── what people did ───────────────────────────────────────────────────
  const windowEvents = events.filter((r) => within(r.at, inWindow));
  const steps = funnel(windowEvents, fresh);
  const watched = filmRows(windowEvents).slice(0, 7);
  const skim = skimSummary(windowEvents);
  const ofCounted = (n: number) => (skim.counted === 0 ? '—' : `${n} · ${pct(n / skim.counted)}`);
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
    // The site's own buttons are counted with the website's visits.
    if (!within(c.created_at, inWindow) || isSiteButton(c.source)) continue;
    const key = c.source ?? '(no name on the link)';
    bySource.set(key, (bySource.get(key) ?? 0) + 1);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  // ── searches that found nothing ───────────────────────────────────────
  const citiesOnShow = new Set(
    cityAssemblies.rows
      .filter((a) => a.status === 'ready' && !isOffAir(a.created_at))
      .map((a) => a.city_id),
  );
  const cityRows = cityNames.data ?? [];
  const filmedPlaces: NamedPlace[] = [
    ...cityRows.filter((c) => citiesOnShow.has(c.id)).map((c) => ({ ...c, city: null })),
    ...filmedCommunities,
  ];
  const answeredSince = new Set<string>();
  const unanswered = emptySearches(windowEvents).flatMap((s) => {
    const q = mobileSearchQuerySchema.safeParse(s.q);
    if (!q.success) return [];
    const answer = answerFromFilms(q.data, filmedPlaces);
    if (answer?.kind === 'found') {
      answeredSince.add(answer.name);
      return [];
    }
    return [{ ...s, q: q.data, answer }];
  });
  if (searchOrder === 'most') unanswered.sort((a, b) => b.people - a.people || b.times - a.times);
  const searchRead = await Promise.all(
    unanswered.slice(0, SEARCHES_SHOWN).map(async (s) => {
      const answer =
        s.answer ??
        answerFromPlace(s.q, await resolveSearchPlace(s.q), s.schools, filmedPlaces, (place) => {
          const cityId = cityRows.find((c) => c.name === place.name)?.id;
          return (
            boards.rows.find((b) =>
              place.kind === 'city'
                ? cityId !== undefined && b.city_id === cityId
                : b.community_id === place.communityId,
            ) ?? null
          );
        });
      // A school's name that found its school was answered.
      if (answer.kind === 'found' || answer.kind === 'school') return [];
      return [[s.q, s.people, s.times, shortDay(dayKey(s.lastAt)), ...searchCells(answer)]];
    }),
  );
  const searchTable = searchRead.flat();

  // ── supply ────────────────────────────────────────────────────────────
  const communityFilms = filmState(
    assemblies.rows.map((a) => ({ place: a.community_id, ...a })),
    weekAgo,
  );
  const cityFilms = filmState(
    cityAssemblies.rows.map((a) => ({ place: a.city_id, ...a })),
    weekAgo,
  );
  const made = clipsReady.count ?? 0;
  const failed = clipsFailed.count ?? 0;
  const spotlights = films.data ?? [];
  const hostAge = reportAgeSec(host?.reportedAt ?? null, now.getTime());
  const daemons = (host?.report.processes ?? []).filter((p) => p.installed && !p.schedule);
  const openIncidents = incidents.filter((i) => !i.closedAt);
  const macOk = host !== null && hostAge !== null && hostAge <= REPORT_STALE_SEC;

  // ── waiting on someone ────────────────────────────────────────────────
  const boardsIn = (...states: string[]) => boards.rows.filter((b) => states.includes(b.state));
  const toReview = boardsIn('review');
  const oldestReview = toReview.map((b) => b.created_at).sort()[0] ?? null;
  const feedbackWaiting = feedbackOpen.data ?? [];

  // ── Community Picks and homes looked up ───────────────────────────────
  const pickRows = (picks.data ?? []).filter((p) => showTeam || !teamAgents.has(p.agent_id));
  const pickIds = new Set(pickRows.map((p) => p.id));
  const sentPicks = pickRows.filter((p) => p.sent_at && !p.draft);
  const reactions = (pickReactions.data ?? []).filter((r) => pickIds.has(r.pick_id));
  const follows = (pickFollows.data ?? []).filter((f) => pickIds.has(f.pick_id)).length;
  const agentRows = agentSteps(
    agents.filter((a) => showTeam || !teamAgents.has(a.id)),
    {
      shares: agentShares.rows,
      picks: picks.data ?? [],
      spotlights,
      views: agentViews.rows,
      taps: agentTaps.rows,
    },
  );
  const agentReach = agentFunnel(agentRows);
  const lookupRows = (lookups.data ?? []).filter(
    (l) => showTeam || !l.user_id || !ours.users.has(l.user_id),
  );
  const unfilmedIds = [
    ...new Set(lookupRows.flatMap((l) => (l.community_id && !l.filmed ? [l.community_id] : []))),
  ];
  const unfilmedNames = new Map<string, string>();
  if (unfilmedIds.length > 0) {
    const named = await sb.from('communities').select('id, name, city').in('id', unfilmedIds);
    for (const c of named.data ?? []) {
      unfilmedNames.set(c.id, c.city ? `${c.name} · ${c.city}` : c.name);
    }
  }
  const askedFor = [
    ...(requests.data ?? []).map((r) => ({
      what: r.place_name ?? `"${r.q}"${requestPin(r)}`,
      how: `Request${r.community_id ? ' · matched' : ''}`,
      at: r.created_at,
    })),
    ...lookupRows.flatMap((l) =>
      l.community_id && !l.filmed
        ? [
            {
              what: unfilmedNames.get(l.community_id) ?? l.community_id.slice(0, 8),
              how: 'Home looked up, no film',
              at: l.created_at,
            },
          ]
        : [],
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  // ── answers, builds, taps ─────────────────────────────────────────────
  const questions = questionRows(windowEvents).slice(0, 8);
  const versions = versionRows(events.filter((r) => r.at > weekAgo));
  const tapped = taps(windowEvents);

  // ── the website ───────────────────────────────────────────────────────
  const site = siteSummary(siteRead.rows.filter((r) => within(r.at, inWindow)));
  const siteButtonTaps = clicks.rows.filter(
    (c) => within(c.created_at, inWindow) && isSiteButton(c.source),
  ).length;

  // ── spend ─────────────────────────────────────────────────────────────
  // Google's own figures (`cloud_costs`, phase1041) where it has published
  // them; before that, the Mac's ledger estimate. Claude: the ledger is all
  // there is. Seedance: each clip's own cost.
  const cloudRows = (cloudRead.data ?? []).map((r) => ({
    ...r,
    budget: r.budget as CloudBudget,
    cost_mtd: Number(r.cost_mtd),
  }));
  const ledgerOf = new Map<string, number>();
  const byItem = new Map<string, number>();
  let unpricedCalls = 0;
  let ledgerAt: string | null = null;
  for (const r of spendRead.data ?? []) {
    const key = `${r.day}|${r.provider}`;
    ledgerOf.set(key, (ledgerOf.get(key) ?? 0) + Number(r.usd));
    if (!inWindow.has(r.day)) continue;
    const item = `${PROVIDER_NAMES[r.provider] ?? r.provider} · ${r.item}`;
    byItem.set(item, (byItem.get(item) ?? 0) + Number(r.usd));
    unpricedCalls += r.unpriced;
    if (!ledgerAt || r.updated_at > ledgerAt) ledgerAt = r.updated_at;
  }
  const seedanceOf = new Map<string, number>();
  for (const c of seedance.rows) {
    const d = dayKey(c.created_at);
    seedanceOf.set(d, (seedanceOf.get(d) ?? 0) + Number(c.cost_usd ?? 0));
  }
  const monthDays = lastDays(Number(today.slice(8, 10)), now);
  const cloudDays = new Map(
    cloudByDay(cloudRows, [...new Set([...monthDays, ...days])].sort()).map((c) => [c.day, c]),
  );
  const spendOn = (day: string) => {
    const c = cloudDays.get(day);
    const billed = c?.gemini !== null && c?.gemini !== undefined;
    return {
      claude: ledgerOf.get(`${day}|claude`) ?? 0,
      gemini: billed ? (c?.gemini ?? 0) : (ledgerOf.get(`${day}|gemini`) ?? 0),
      maps: c?.maps ?? ledgerOf.get(`${day}|google-maps`) ?? 0,
      otherGoogle: c?.other ?? 0,
      seedance: seedanceOf.get(day) ?? 0,
      billed,
    };
  };
  const sumOf = (list: readonly string[]) =>
    list.map(spendOn).reduce(
      (t, d) => ({
        claude: t.claude + d.claude,
        gemini: t.gemini + d.gemini,
        maps: t.maps + d.maps,
        otherGoogle: t.otherGoogle + d.otherGoogle,
        seedance: t.seedance + d.seedance,
      }),
      { claude: 0, gemini: 0, maps: 0, otherGoogle: 0, seedance: 0 },
    );
  const inWindowSpend = sumOf(days);
  const spendTotal =
    inWindowSpend.claude +
    inWindowSpend.gemini +
    inWindowSpend.maps +
    inWindowSpend.otherGoogle +
    inWindowSpend.seedance;
  const firstBilled = days.find((d) => spendOn(d).billed) ?? null;
  // This month: Google's running total as it last published it.
  const googleMonth = monthToDate(
    cloudRows.filter((r) => r.period_start.slice(0, 7) === today.slice(0, 7)),
  );
  const monthLedger = sumOf(monthDays);
  const topItems = [...byItem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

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
  // A review of a metro area (phase1467) names its area.
  const reviewAreas = await areaPlaces(sb, 'community_reviews');

  const reviews: ReviewListRow[] = reviewRows.map((r) => {
    const c = r.communities as { name: string; city: string | null; slug: string } | null;
    const city = r.cities as { name: string; slug: string } | null;
    const area = reviewAreas.get(r.id);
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
      // A review is about one place: a community, a city (phase372) or a metro area (phase1467).
      place: c
        ? { name: c.name, detail: c.city ?? '', href: `/c/${c.slug}` }
        : city
          ? { name: city.name, detail: 'city page', href: `/watch/city/${city.slug}` }
          : area
            ? areaPlaceLink(area)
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
          Team and simulators {showTeam ? 'shown' : 'hidden'} ({ours.phones.size})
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

      <SiteHealth />
      <AppErrors />

      <div className="flex flex-wrap gap-2 text-[13px]">
        <span className="self-center text-ink2 text-xs">Waiting on someone:</span>
        <Waiting
          href="/review"
          n={toReview.length}
          what="storyboards to review"
          note={
            oldestReview
              ? `oldest ${formatDuration((now.getTime() - Date.parse(oldestReview)) / 1000)}`
              : undefined
          }
        />
        <Waiting
          href="/review?q=rendering"
          n={boardsIn('fixing', 'rendering').length}
          what="on the Mac"
          quiet
        />
        <Waiting href="/admin/feedback" n={feedbackWaiting.length} what="feedback not handled" />
        <Waiting href="#reviews" n={waitingReviews} what="reviews to approve" />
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
          note="Taps on handed-out percho.co/app links, by the name on the link (?s=). The site's own App Store buttons are under Website. A tap is not an install."
        >
          <Table head={['Link', 'Taps']} rows={sources} />
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card
          title="Website"
          note={`percho.co in these ${window} days, counted by the page itself since phase1038. A visit is one browser tab; the team's visits are in here.`}
        >
          <div className="mb-3 grid grid-cols-4 gap-2 text-center">
            {[
              ['Visits', site.visits],
              ['Pages', site.views],
              ['On a phone', pct(site.phoneShare)],
              ['App Store taps', siteButtonTaps],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-bg px-2 py-2">
                <div className="font-semibold text-xl tabular-nums">{v}</div>
                <div className="text-muted text-xs">{k}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Table head={['Page', 'Views']} rows={site.pages} />
            <Table head={['Came from', 'Visits']} rows={site.from} />
          </div>
        </Card>
        <Card
          title="Question cards"
          note={`What people answered in these ${window} days, each person's last answer. Builds before phase1038 say only which door, not its words.`}
        >
          <Table
            head={['Question', 'People', 'Answers']}
            rows={questions.map((q) => [
              <span key={q.id} className="font-mono text-xs">
                {q.id}
              </span>,
              q.installs,
              <span key={`${q.id}-a`} className="text-xs">
                {q.answers.map((a) => `${a.answer} ${a.installs}`).join(' · ')}
              </span>,
            ])}
          />
        </Card>
      </div>

      <Card
        title="Searches that found nothing"
        note={
          <>
            What people ended up typing in these {window} days that still leads to no film
            {showTeam ? ', the team’s included' : ', the team left out'}.{' '}
            {(['latest', 'most'] as const).map((order) => (
              <Link
                key={order}
                href={`${href({ searches: order })}#searches`}
                className={`mr-2 ${order === searchOrder ? 'font-semibold text-ink' : 'text-green hover:underline'}`}
              >
                {order === 'latest' ? 'Latest first' : 'Most people first'}
              </Link>
            ))}
          </>
        }
      >
        <div id="searches" className="scroll-mt-4">
          <Table
            head={['Typed', 'People', 'Times', 'Last', 'Today', 'What you can do']}
            rows={searchTable}
          />
        </div>
        {unanswered.length > SEARCHES_SHOWN ? (
          <p className="mt-2 text-muted text-xs">
            {unanswered.length - SEARCHES_SHOWN} more not shown.
          </p>
        ) : null}
        {answeredSince.size > 0 ? (
          <p className="mt-2 text-muted text-xs">
            Found nothing then, have a film now: {[...answeredSince].join(', ')}.
          </p>
        ) : null}
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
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
          {/* How a film is gone through, since a tap turns its pictures (phase1685). */}
          <p className="mt-4 mb-1.5 font-semibold text-[13px]">How films were gone through</p>
          <Pairs
            rows={[
              ['Watches on the feed', skim.watches],
              ['From an app that records this', skim.counted],
              ['Turned a picture by a tap', ofCounted(skim.turned)],
              ['Pictures turned, by who turned any (middle)', skim.turnsEach ?? '—'],
              ['Touched the progress bar', ofCounted(skim.touchedBar)],
              ['Held the film still', ofCounted(skim.held)],
              ['Got past half the film', ofCounted(skim.pastHalf)],
              ['Got to its end', ofCounted(skim.toEnd)],
            ]}
          />
        </Card>
        <Card
          title="Places people asked for"
          note='Taps on "Request" after an empty search, and homes looked up in a community with no film'
        >
          <Table
            head={['Asked for', 'How', 'When']}
            rows={askedFor.map((r) => [r.what, r.how, dateFormat.format(new Date(r.at))])}
          />
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card
          title="Community Picks"
          note={
            showTeam ? 'Every list, the team’s included' : 'Lists sent by agents outside the team'
          }
        >
          <Pairs
            rows={[
              ['Lists sent', sentPicks.length],
              [
                `Sent in ${window} days`,
                sentPicks.filter((p) => within(p.sent_at ?? '', inWindow)).length,
              ],
              ['Opened by the client', sentPicks.filter((p) => p.opened_at).length],
              [
                'Places liked · passed',
                `${reactions.filter((r) => r.verdict === 'like').length} · ${reactions.filter((r) => r.verdict === 'pass').length}`,
              ],
              ['Tours watched', reactions.filter((r) => r.watched_at).length],
              ['Clients following new homes', follows],
              ['Agents who sent one', new Set(sentPicks.map((p) => p.agent_id)).size],
            ]}
          />
        </Card>
        <Card title="Homes looked up" note={`Agents' "Look up a home", these ${window} days`}>
          <Pairs
            rows={[
              ['Looked up', lookupRows.length],
              ['In a community with a film', lookupRows.filter((l) => l.filmed).length],
              [
                'In a community with no film',
                lookupRows.filter((l) => l.community_id && !l.filmed).length,
              ],
              ['In no community Percho knows', lookupRows.filter((l) => !l.community_id).length],
            ]}
          />
        </Card>
        <Card
          title="App builds"
          note="People active in the last 7 days, by the app they last opened"
        >
          <Table head={['Version', 'People']} rows={versions.map((v) => [v.version, v.installs])} />
        </Card>
        <Card title="Other taps" note={`These ${window} days`}>
          <Pairs
            rows={[
              ['First open: buyer · agent', `${tapped.buyers} · ${tapped.agents}`],
              ['Share sheet opened → sent', `${tapped.shareOpened} → ${tapped.shareSent}`],
              ['Sign-in tries · failed', `${tapped.signInTries} · ${tapped.signInFailed}`],
              ['Explore taps', tapped.exploreTaps],
              ['Finder places opened', tapped.finderOpens],
              [
                'Tutorials finished · skipped',
                `${tapped.tutorialsDone} · ${tapped.tutorialsSkipped}`,
              ],
            ]}
          />
        </Card>
      </div>

      <Card
        title="Agents, one by one"
        note={`How far each agent has gone, of all time${showTeam ? '' : ', the team left out'}. Views and App Store taps are of films they shared, counted by the name on the link; views are counted from phase1155 on. A list reads as opened when anyone opens its link, the agent included. Installs by link are in App Store Connect → Analytics → Sources → Campaigns.`}
      >
        <div className="mb-3 grid grid-cols-4 gap-2 text-center">
          {[
            ['Signed up', agentReach.signedUp],
            ['Sent something', agentReach.sent],
            ['It was opened', agentReach.opened],
            ['Someone went to the App Store', agentReach.tapped],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-bg px-2 py-2">
              <div className="font-semibold text-xl tabular-nums">{v}</div>
              <div className="text-muted text-xs">{k}</div>
            </div>
          ))}
        </div>
        <Table
          head={[
            'Agent',
            'Signed up',
            'Films sent',
            'Lists sent',
            'Lists opened',
            'Spotlights live',
            'Views of their films',
            'On to the App Store',
          ]}
          rows={agentRows.map((a) => [
            a.brokerage ? `${a.name} · ${a.brokerage}` : a.name,
            shortDay(dayKey(a.signedUp)),
            a.shares,
            a.picksSent,
            a.picksOpened,
            a.spotlightsLive,
            a.linkViews,
            a.storeTaps,
          ])}
        />
      </Card>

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
            ]}
          />
        </Card>
        <Card
          title="What is in the app"
          note="Films on show — an off-air cut waiting for review is not"
        >
          <Pairs
            rows={[
              ['Communities with a film', communityFilms.onShow],
              ['Cities with a film', cityFilms.onShow],
              ['New cut waiting (not yet on show)', communityFilms.waiting + cityFilms.waiting],
              ['Withdrawn, waiting for footage', communityFilms.withdrawn + cityFilms.withdrawn],
              ['Homes for sale', homes.count ?? 0],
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
              [
                'Places on show for the first time',
                communityFilms.firstThisWeek + cityFilms.firstThisWeek,
              ],
              [
                'Cuts put on show, re-cuts included',
                communityFilms.shownThisWeek + cityFilms.shownThisWeek,
              ],
              ['Cuts made off air', communityFilms.offAirThisWeek + cityFilms.offAirThisWeek],
              ['Clips made', made.toLocaleString()],
              ['Clips that failed', `${failed} · ${pct(share(failed, made + failed))}`],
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

      <Card
        title={`AI and API spend · ${window} days · ${formatUsd(spendTotal)}`}
        note={
          <>
            Google (Gemini API, Maps and anything else on the billing account) is Google's own
            figure, published by three "Percho dashboard" budgets
            {googleMonth
              ? `, last ${formatDuration((now.getTime() - Date.parse(googleMonth.at)) / 1000)} ago`
              : ' — none published yet'}
            ; it lags the calls by a few hours and counts before any credit.
            {firstBilled === days[0]
              ? ''
              : ` Days before ${firstBilled ? shortDay(firstBilled) : 'that'} show the Mac's ledger estimate for Gemini and Maps, which misses search fees, text to speech and calls made off the Mac.`}{' '}
            Claude is the Mac's ledger at list price
            {ledgerAt
              ? `, added up ${formatDuration((now.getTime() - Date.parse(ledgerAt)) / 1000)} ago`
              : ''}
            ; Seedance is each clip's own cost.
            {unpricedCalls > 0
              ? ` ${unpricedCalls.toLocaleString()} ledger calls on a model with no price are counted at $0.`
              : ''}
          </>
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-5">
          {[
            [
              'This month, all',
              formatUsd(
                (googleMonth?.all ?? monthLedger.gemini + monthLedger.maps) +
                  monthLedger.claude +
                  monthLedger.seedance,
              ),
            ],
            [
              googleMonth ? 'Google, billed' : 'Google, estimated',
              formatUsd(googleMonth?.all ?? monthLedger.gemini + monthLedger.maps),
            ],
            ['· Gemini API', formatUsd(googleMonth?.gemini ?? monthLedger.gemini)],
            ['· Google Maps', formatUsd(googleMonth?.maps ?? monthLedger.maps)],
            [
              'Claude · Seedance',
              `${formatUsd(monthLedger.claude)} · ${formatUsd(monthLedger.seedance)}`,
            ],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-bg px-3 py-2">
              <div className="font-semibold text-xl tabular-nums">{v}</div>
              <div className="text-muted text-xs">{k}</div>
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1.2fr]">
          <ColumnChart
            prefix="$"
            points={days.map((d) => {
              const s = spendOn(d);
              return {
                label: shortDay(d),
                value: Math.round(s.claude + s.gemini + s.maps + s.otherGoogle + s.seedance),
              };
            })}
          />
          <Pairs
            rows={[
              ['Gemini API', formatUsd(inWindowSpend.gemini)],
              ['Claude', formatUsd(inWindowSpend.claude)],
              ['Google Maps', formatUsd(inWindowSpend.maps)],
              ['Other Google', formatUsd(inWindowSpend.otherGoogle)],
              ['Seedance', formatUsd(inWindowSpend.seedance)],
            ]}
          />
          <Table
            head={['By step — the Mac’s ledgers, estimates', '']}
            rows={topItems.map(([item, usd]) => [
              <span key={item} className="text-xs">
                {item}
              </span>,
              formatUsd(usd),
            ])}
          />
        </div>
      </Card>

      <Section
        title="Store app vs main"
        note="The dev build on your phone runs main. Store users run their build's last OTA — what main has that they don't is listed here until the next OTA."
      >
        <ReleaseGap rows={releaseRead.data ?? []} now={now.getTime()} />
      </Section>

      <section id="reviews" className="space-y-2">
        <h2 className="font-semibold text-base">Reviews</h2>
        <p className="text-ink2 text-xs">
          {waitingReviews} waiting. A review is shown to nobody until it is approved here. Hide
          takes one off the page; the writer cannot bring it back.
        </p>
        {waitingReviews > 0 ? (
          <ReviewList rows={reviews} />
        ) : (
          <details>
            <summary className="cursor-pointer text-ink2 text-sm">
              Nothing waiting — show the {reviews.length} approved or hidden
            </summary>
            <div className="mt-2">
              <ReviewList rows={reviews} />
            </div>
          </details>
        )}
      </section>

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
            ours.phones.get(i.install_id) ?? '',
          ])}
        />
      </Section>
    </div>
  );
}
