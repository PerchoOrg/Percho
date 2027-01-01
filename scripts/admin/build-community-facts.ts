/**
 * Build `community_home_facts`: what two years of FMLS closed sales say about
 * the homes of each community Percho films — kinds, year built, size, lot,
 * the association's dues and what it shares.
 *
 * Why (phase740): the Search tab finds communities by these, the feed's
 * question cards are decided by them, and each community's page prints them
 * with their basis (docs/design/community-finder.md). What they mean and
 * whose sales count for a community is `apps/web/lib/fmls-stats/facts.ts`
 * (tested); this file is the I/O.
 *
 * Which communities: every one Percho holds (phase780, owner 2026-12-07:
 * 「要把fmls计算的数据做成community层面的property并存储在数据库的表里」).
 * Until then only the filmed ones and the film targets were counted.
 *
 * The table is replaced whole: a community that no longer has a sale
 * loses its row — unless homes are for sale there, when its row carries the
 * price range alone (phase776, one sale enough since phase1574). `--profiles` then runs `community:profile` for
 * the filmed communities, which carries the figures into `communities.profile`
 * — the only place the apps read them from.
 *
 * What Search finds a community by (phase1651) is worked out here too, looser
 * than its page's amenities: a quarter of its listings, or its own facts. The
 * facts of a filmed community are read by Codex, on the plan, when they are
 * newer than the last time and speak of something its listings do not name
 * (`apps/web/lib/fmls-stats/search-amenities.ts`).
 *
 * The unfilmed communities' rows stay in the table and go on no page
 * (phase780): the name rules (`facts.ts`) were checked against the filmed ones, and
 * over all 22,734 they hand some small complexes a whole neighbourhood's
 * sales — "Morningside Towns Units 30-33…" read 253 sales under "morningside"
 * — and 2,752 rows are a price from one to three listings. Do not run
 * `community:profile --all` on these until the matching is tightened.
 *
 * Fail-safe, as in `build-fmls-stats.ts`: the feed must look like the live
 * dataset before anything is read, a run with too few sales writes nothing,
 * and a failed request ends the run with the table untouched.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web community:facts            # read, build, print
 *   pnpm --filter @percho/web community:facts --apply    # …and write
 *   pnpm --filter @percho/web community:facts --apply --profiles
 *   pnpm --filter @percho/web community:facts --apply --only-visits   # where Directions ends, nothing else
 *   pnpm --filter @percho/web community:facts --fields   # is each field asked for in the feed, and filled?
 *
 * DRY RUN BY DEFAULT. Scheduled weekly by `com.percho.community-facts.plist`
 * (beside this file), which passes --apply --profiles:
 *   cp scripts/admin/com.percho.community-facts.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.community-facts.plist
 *   tail ~/Library/Logs/percho-community-facts.log
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { toSort } from '../../apps/web/lib/communities/fact-sections.js';
import { type FactRow, newestAnswer } from '../../apps/web/lib/communities/facts-store.js';
import { openPageData } from '../../apps/web/lib/communities/page-data.js';
import { type Visit, visitPoint } from '../../apps/web/lib/communities/visit.js';
import type { PerchoCommunity } from '../../apps/web/lib/fmls-stats/build.js';
import {
  FACTS_SELECT,
  type FactsRow,
  HOME_FEATURES,
  type HomeFacts,
  buildHomeFacts,
  cityPrices,
  salesByCommunity,
} from '../../apps/web/lib/fmls-stats/facts.js';
import {
  type Shares,
  askShares,
  searchAmenities,
  toAsk,
} from '../../apps/web/lib/fmls-stats/search-amenities.js';
import { haversineMeters } from '../../apps/web/lib/geo/distance.js';
import type { GeoJsonPolygonLike } from '../../apps/web/lib/geo/point-in-polygon.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { batchWait } from '../../apps/web/lib/mls/feed-allowance.js';
import { readAllPages, readByIds } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const PROFILES = process.argv.includes('--profiles');
/** Write where Directions takes a buyer (phase1605) and leave every figure as it is. */
const ONLY_VISITS = process.argv.includes('--only-visits');
/** Print, for each field `FACTS_SELECT` asks for, whether the feed has it and how often it is filled. */
const FIELDS = process.argv.includes('--fields');
/** The live feed has ~28,000 Active residential rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
/** Two years of the live feed is ~140,000 sales. */
const MIN_CLOSED = 80_000;
const MONTHS = 24;
/** Windows read at once. The pace below, not this, is what keeps to the feed's limit. */
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
/** Active listings are read in price slices so no one read is very long. */
const ACTIVE_PRICE_EDGES = [0, 250_000, 350_000, 450_000, 600_000, 900_000, 10_000_000_000];
const WRITE_ROWS = 200;
/** An end point this near the community's own is not held against its boundary. */
const NEAR_M = 400;
/** Codex runs at once, as `fact-sections.ts` has. */
const ASK_AT_ONCE = 8;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient({ timeoutMs: 60_000 });
const here = dirname(fileURLToPath(import.meta.url));

let nextSlot = 0;
function pace(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + REQUEST_GAP_MS;
  return new Promise((resolve) => setTimeout(resolve, at - now));
}

const RESIDENTIAL = "PropertyType eq 'Residential'";

interface Window {
  from: string;
  to: string;
}

/** The last `MONTHS` months and the one under way, each in two halves. */
function closedWindows(now: Date): Window[] {
  const out: Window[] = [];
  for (let back = MONTHS; back >= 0; back--) {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
    const month = first.toISOString().slice(0, 7);
    out.push(
      { from: `${month}-01`, to: `${month}-16` },
      { from: `${month}-16`, to: next.toISOString().slice(0, 10) },
    );
  }
  return out;
}

/** Run `job` over `items`, `WORKERS` at a time, keeping the order of results. */
async function pooled<T, R>(items: T[], job: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let i = next++; i < items.length; i = next++) {
        const item = items[i];
        if (item !== undefined) out[i] = await job(item);
      }
    }),
  );
  return out;
}

/**
 * One page of whole records, read for their keys alone: which of the fields
 * this build asks for the feed carries, on how many of the page's rows, and
 * as what type. Names, counts and types — never a listing's values.
 */
async function fields() {
  const page = await bridge.listProperties(
    { raw: `StandardStatus eq 'Closed' and ${RESIDENTIAL}` },
    200,
    0,
  );
  const rows = page.value as unknown as Record<string, unknown>[];
  const filled = (v: unknown) =>
    v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);
  for (const name of FACTS_SELECT) {
    const has = rows.filter((r) => name in r).length;
    const values = rows.map((r) => r[name]).filter(filled);
    const types = [...new Set(values.map((v) => (Array.isArray(v) ? 'array' : typeof v)))];
    console.error(
      `[community-facts] ${name}: ${has === 0 ? 'NOT IN THE FEED' : `filled on ${values.length} of ${rows.length}`}${types.length ? ` (${types.join(', ')})` : ''}`,
    );
  }
}

/**
 * What the filmed communities' own facts say they share, for what their
 * listings name too seldom. Asked where the facts are newer than the last
 * ask or speak of something not asked about yet; an ask that fails keeps
 * what was known, and is made again next week.
 */
async function sharesOfFacts(
  places: { id: string; slug: string; name: string }[],
  homes: ReadonlyMap<string, HomeFacts>,
): Promise<Map<string, string[]>> {
  const rows = await readAllPages<FactRow & { community_id: string }>((from, to) =>
    sb
      .from('community_facts')
      .select('*')
      .is('left_out', null)
      .not('plain_line', 'is', null)
      .order('community_id')
      .order('answer')
      .order('side')
      .order('place')
      .range(from, to),
  );
  const byPlace = new Map<string, FactRow[]>();
  for (const r of rows) {
    const own = byPlace.get(r.community_id);
    if (own) own.push(r);
    else byPlace.set(r.community_id, [r]);
  }
  const cities = new Map(
    (
      await readByIds<{ id: string; city: string | null; state: string | null }>(
        places.map((p) => p.id),
        (ids, from, to) =>
          sb
            .from('communities')
            .select('id, city, state')
            .in('id', ids)
            .order('id')
            .range(from, to),
      )
    ).map((c) => [c.id, c]),
  );
  const kept = await openPageData<Shares>(sb, 'shares');
  const queue = places.flatMap((place) => {
    const newest = newestAnswer(byPlace.get(place.id) ?? []);
    const answer = newest[0]?.answer;
    const own = homes.get(place.id);
    const said = toSort(newest);
    const asked = toAsk(own?.amenityShare ?? {}, own?.sales ?? 0, said);
    const was = kept.communities[place.slug];
    const known = was?.answer === answer && asked.every((a) => was?.asked.includes(a));
    return answer && asked.length > 0 && !known ? [{ place, answer, asked, said }] : [];
  });
  const toDo = queue.length;
  let failed = 0;
  await Promise.all(
    Array.from({ length: ASK_AT_ONCE }, async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const { city = null, state = null } = cities.get(q.place.id) ?? {};
        try {
          const has = await askShares({ ...q.place, city, state }, q.asked, q.said);
          kept.communities[q.place.slug] = { answer: q.answer, asked: q.asked, has };
        } catch (e) {
          failed += 1;
          console.error(
            `[community-facts] shares of ${q.place.slug}: ${e instanceof Error ? e.message : e}`,
          );
        }
      }
    }),
  );
  const saved = await kept.save();
  console.error(
    `[community-facts] what the facts say is shared: ${toDo} asked, ${failed} failed, ${saved.written} written.`,
  );
  return new Map(
    places.flatMap((p) => {
      const was = kept.communities[p.slug];
      return was ? [[p.id, was.has] as const] : [];
    }),
  );
}

async function main() {
  if (FIELDS) return fields();
  const now = new Date();
  const probe = await bridge.listProperties(
    { raw: `StandardStatus eq 'Active' and ${RESIDENTIAL}` },
    1,
    0,
  );
  const liveActive = probe['@odata.count'] ?? 0;
  if (liveActive < MIN_LIVE_ACTIVE) {
    console.error(
      `[community-facts] the feed shows ${liveActive} active listings — not the live dataset. Nothing built.`,
    );
    process.exit(1);
  }

  // About 900 requests of an hour's 5,000, which the refresh of the homes for
  // sale all but uses up. Six runs by hand on 2026-12-31 took the hour before one.
  const rest = batchWait(now, bridge.allowance);
  if (rest > 0) {
    console.error(
      `[community-facts] the feed is others' for ${Math.ceil(rest / 60_000)} minutes yet`,
    );
    await new Promise((resolve) => setTimeout(resolve, rest));
  }

  const windows = closedWindows(now);
  let done = 0;
  const closed = (
    await pooled(windows, async (w) => {
      const rows = await bridge.selectProperties<FactsRow>(
        {
          raw: `CloseDate ge ${w.from} and CloseDate lt ${w.to} and StandardStatus eq 'Closed' and ${RESIDENTIAL}`,
        },
        FACTS_SELECT,
        pace,
      );
      done += 1;
      if (done % 10 === 0) console.error(`[community-facts] ${done}/${windows.length} windows`);
      return rows;
    })
  ).flat();
  if (closed.length < MIN_CLOSED) {
    console.error(
      `[community-facts] only ${closed.length} sales in ${MONTHS} months — nothing written from a read this thin.`,
    );
    process.exit(1);
  }
  const active = (
    await pooled(ACTIVE_PRICE_EDGES.slice(0, -1), (lo) => {
      const hi = ACTIVE_PRICE_EDGES[ACTIVE_PRICE_EDGES.indexOf(lo) + 1];
      return bridge.selectProperties<FactsRow>(
        {
          raw: `StandardStatus eq 'Active' and ${RESIDENTIAL} and ListPrice ge ${lo} and ListPrice lt ${hi}`,
        },
        FACTS_SELECT,
        pace,
      );
    })
  ).flat();

  const films = await readAllPages<{ community_id: string | null }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .order('id')
      .range(from, to),
  );
  const filmed = new Set(films.flatMap((f) => (f.community_id ? [f.community_id] : [])));
  const communities = await readAllPages<PerchoCommunity & { slug: string }>((from, to) =>
    sb
      .from('communities')
      .select('id, slug, name, county, city, lat, lng')
      .order('id')
      .range(from, to),
  );

  const names = JSON.parse(readFileSync(join(here, 'data/community-fmls-names.json'), 'utf8')) as {
    communities: Record<string, string[]>;
    neighbours: Record<string, string[]>;
  };
  const byId = (bySlug: Record<string, string[]>) =>
    new Map(
      communities.flatMap((c) => {
        const list = bySlug[c.slug];
        return list ? [[c.id, list] as const] : [];
      }),
    );
  const aliases = byId(names.communities);
  const neighbours = byId(names.neighbours);

  const facts = buildHomeFacts({ closed, active, communities, aliases, neighbours });
  // Each city's own sale prices (phase1101): every city card's price, and a
  // community's where it has too few sales of its own.
  const cityRows = await readAllPages<{ id: string; name: string; state: string }>((from, to) =>
    sb.from('cities').select('id, name, state').order('id').range(from, to),
  );
  const cityFacts = cityPrices(closed, cityRows);
  console.error(
    `[community-facts] ${cityFacts.length} of ${cityRows.length} cities with a sale under their name`,
  );
  const withFilm = facts.filter((f) => filmed.has(f.communityId));
  const missing = communities
    .filter((c) => filmed.has(c.id) && !facts.some((f) => f.communityId === c.id))
    .map((c) => c.slug);
  console.error(
    `[community-facts] ${closed.length} closed, ${active.length} active; ${communities.length} communities asked ` +
      `(${filmed.size} filmed), ${facts.length} with facts (${withFilm.length} filmed).`,
  );
  if (missing.length > 0) {
    console.error(`[community-facts] filmed, nothing sold or for sale: ${missing.join(', ')}`);
  }
  // What phase1093's figures come to among the filmed communities: counts, to
  // judge the lines the page builder draws — no community's own figures.
  const counted = withFilm.filter((f) => f.featureShare);
  const at = (share: number | undefined, line: number) => (share ?? 0) >= line;
  console.error(
    `[community-facts] of ${counted.length} filmed with a sale — half or more of the homes (a third or more): ${HOME_FEATURES.map(
      (k) =>
        `${k} ${counted.filter((f) => at(f.featureShare?.[k], 0.5)).length} (${counted.filter((f) => at(f.featureShare?.[k], 0.33)).length})`,
    ).join(', ')}; named on half the listings: ${(['fitness', 'trails', 'dogpark'] as const)
      .map((k) => `${k} ${counted.filter((f) => at(f.amenityShare[k], 0.5)).length}`)
      .join(', ')}; middle bedrooms: ${[2, 3, 4, 5, 6]
      .map((n) => `${n} → ${counted.filter((f) => f.beds?.mid === n).length}`)
      .join(', ')}.`,
  );

  // Where Directions takes a buyer (phase1605): from the same rows, closed and
  // for sale, of the communities that have their own.
  const homes = salesByCommunity({
    closed: [...closed, ...active],
    communities,
    aliases,
    neighbours,
  });
  const visits: Record<string, Visit> = {};
  for (const c of communities) {
    const visit = visitPoint(homes.get(c.id) ?? []);
    if (visit) visits[c.slug] = visit;
  }
  // One far from the community's own point may be of homes that only share its
  // name: the boundary says. All of them are 277 MB, these about 26.
  const far = communities.flatMap((c) => {
    const visit = visits[c.slug];
    const { lat, lng } = c;
    return visit && lat !== null && lng !== null && haversineMeters({ lat, lng }, visit) > NEAR_M
      ? [{ id: c.id, slug: c.slug, lat, lng }]
      : [];
  });
  const bounds = new Map(
    (
      await readByIds<{ id: string; boundary: unknown }>(
        far.map((c) => c.id),
        (ids, from, to) =>
          sb
            .from('communities')
            .select('id, boundary')
            .in('id', ids)
            .not('boundary', 'is', null)
            .order('id')
            .range(from, to),
      )
    ).map((r) => [r.id, r.boundary as GeoJsonPolygonLike]),
  );
  let moved = 0;
  for (const c of far) {
    const boundary = bounds.get(c.id);
    const was = visits[c.slug];
    const visit = boundary && visitPoint(homes.get(c.id) ?? [], { ...c, boundary });
    if (!visit || !was) continue;
    if (visit.lat !== was.lat || visit.lng !== was.lng) moved += 1;
    visits[c.slug] = visit;
  }
  console.error(
    `[community-facts] ${far.length} end points over ${NEAR_M} m from the community's own, ${bounds.size} with a boundary to ask, ${moved} moved by it`,
  );
  const nowhere = communities.filter((c) => filmed.has(c.id) && !visits[c.slug]);
  console.error(
    `[community-facts] ${Object.keys(visits).length} communities to drive to; of the ${filmed.size} filmed, ${nowhere.length} without: ${nowhere.map((c) => c.slug).join(', ')}`,
  );

  if (!APPLY) {
    console.error('[community-facts] dry run — pass --apply to write.');
    return;
  }
  const driveTo = await openPageData<Visit>(sb, 'visit');
  for (const slug of Object.keys(driveTo.communities))
    if (!visits[slug]) delete driveTo.communities[slug];
  Object.assign(driveTo.communities, visits);
  const saved = await driveTo.save();
  console.error(`[community-facts] visits: ${saved.written} written, ${saved.removed} removed.`);
  if (ONLY_VISITS) return;
  const shares = await sharesOfFacts(
    communities.filter((c) => filmed.has(c.id)),
    new Map(facts.map((f) => [f.communityId, f])),
  );
  const window_from = windows[0]?.from ?? '';
  const window_to = now.toISOString().slice(0, 10);
  const rows = facts.map((f) => ({
    community_id: f.communityId,
    fmls_names: f.fmlsNames,
    sales: f.sales,
    active: f.active,
    kind_share: f.kindShare,
    built: f.built,
    sqft: f.sqft,
    lot_acres: f.lotAcres,
    dues_monthly: f.duesMonthly,
    amenity_share: f.amenityShare,
    search_amenities: searchAmenities(f.amenityShare, f.sales, shares.get(f.communityId)),
    beds: f.beds,
    feature_share: f.featureShare,
    price: f.price,
    schools: f.schools,
    window_from,
    window_to,
    computed_at: now.toISOString(),
  }));
  for (let i = 0; i < rows.length; i += WRITE_ROWS) {
    const { error } = await sb
      .from('community_home_facts')
      .upsert(rows.slice(i, i + WRITE_ROWS), { onConflict: 'community_id' });
    if (error) throw new Error(`write: ${error.message}`);
  }
  // A community with nothing sold or for sale any more keeps no stale row.
  const kept = new Set(rows.map((r) => r.community_id));
  const had = await readAllPages<{ community_id: string }>((from, to) =>
    sb.from('community_home_facts').select('community_id').order('community_id').range(from, to),
  );
  const stale = had.map((r) => r.community_id).filter((id) => !kept.has(id));
  for (let i = 0; i < stale.length; i += WRITE_ROWS) {
    const { error } = await sb
      .from('community_home_facts')
      .delete()
      .in('community_id', stale.slice(i, i + WRITE_ROWS));
    if (error) throw new Error(`delete: ${error.message}`);
  }
  console.error(`[community-facts] wrote ${rows.length} rows, removed ${stale.length}.`);

  // The cities, written whole the same way.
  const cityWrites = cityFacts.map((c) => ({
    city_id: c.cityId,
    sales: c.sales,
    price: c.price,
    window_from,
    window_to,
    computed_at: now.toISOString(),
  }));
  if (cityWrites.length > 0) {
    const { error } = await sb
      .from('city_home_facts')
      .upsert(cityWrites, { onConflict: 'city_id' });
    if (error) throw new Error(`write cities: ${error.message}`);
  }
  const keptCities = new Set(cityWrites.map((r) => r.city_id));
  const hadCities = await readAllPages<{ city_id: string }>((from, to) =>
    sb.from('city_home_facts').select('city_id').order('city_id').range(from, to),
  );
  const staleCities = hadCities.map((r) => r.city_id).filter((id) => !keptCities.has(id));
  if (staleCities.length > 0) {
    const { error } = await sb.from('city_home_facts').delete().in('city_id', staleCities);
    if (error) throw new Error(`delete cities: ${error.message}`);
  }
  console.error(
    `[community-facts] wrote ${cityWrites.length} cities, removed ${staleCities.length}.`,
  );

  if (!PROFILES) return;
  // The net under the asks (phase1564): a city, a metro area or a community
  // that prints a fact under none of the three heads is sorted, before the
  // pages are built. Nothing to do costs one read; a failure stops nothing here.
  const heads = spawnSync('pnpm', ['--silent', 'facts:tiers', '--missing'], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  const said = `${heads.stdout ?? ''}${heads.stderr ?? ''}`
    .trim()
    .split('\n')
    .slice(-2)
    .join(' | ');
  console.error(`[community-facts] facts:tiers --missing: ${said}`);
  // Every filmed community, not only those with facts: one that lost its row
  // must lose the figures on its page too. Not the unfilmed ones — see the
  // header.
  const slugs = communities.filter((c) => filmed.has(c.id)).map((c) => c.slug);
  const run = spawnSync('pnpm', ['--silent', 'community:profile', ...slugs, '--apply'], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  const tail = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim().split('\n').slice(-3).join(' | ');
  console.error(`[community-facts] community:profile for ${slugs.length} filmed: ${tail}`);
  if (run.status !== 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[community-facts] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
