/**
 * Write `communities.profile` — what a community's explore page says — for
 * one community or for all of them.
 *
 * A profile is computed from what Percho already holds (the schools its
 * listings name against the state, the city's home value against the metro, the words
 * residents use against their neighbours — `lib/communities/profile-build.ts`)
 * and then overlaid, block by block, with whatever was researched by hand for
 * that community under `scripts/admin/community-profiles/<slug>.json`. This
 * script is the only writer, and it refuses anything
 * `lib/zod/community-profile.ts` does not accept, so the page can trust what
 * it reads.
 *
 * Inputs beside the database, all in `scripts/admin/data/`:
 *   zhvi-ga.json       Zillow's home value index per Georgia city (`import-zhvi.ts`)
 *   city-events.json   dated things per city; the phone drops what has passed
 *   community-values.json  county-appraised home values (`import-community-values.ts`)
 *   community-highway.json the drive to the nearest highway (`import-community-highway.ts`)
 *   community-commute.json the drive to each place of work (`import-community-commute.ts`)
 *   community-own-lines.json researched lines about the place (`community-own-lines.ts`)
 * and, for those lines, the Codex plan: `facts-in-plain-words.ts` (a dry run asks too; the
 * answers are kept, so the run that writes does not ask again).
 *
 * Idempotent: every profile is recomputed and only the ones that differ from
 * what is stored are written, so re-run it after a school-score import, a new
 * Zillow month, or an edit to a researched document.
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 *
 * Usage (repo-root .env.local, or the two variables in the environment):
 *   pnpm --filter @percho/web community:profile windward            # one, printed
 *   pnpm --filter @percho/web community:profile windward --apply
 *   pnpm --filter @percho/web community:profile --all
 *   pnpm --filter @percho/web community:profile --all --apply
 *
 * DRY RUN BY DEFAULT. Nothing is written without --apply.
 *
 * A run that would take Safety, the highway minutes, the estimate or the
 * researched facts off a page that has them — or a quarter of its links — writes nothing unless
 * `--allow-drop` is passed (phase527). That is what a checkout whose data
 * files or link tables are behind looks like: on 2026-12-02 a run from an
 * older worktree put fifteen pages back from 19 links to 12.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import { type NearRow, nearestOf } from '../../apps/web/lib/communities/nearest.js';
import { cleanOwnLines } from '../../apps/web/lib/communities/own-lines.js';
import {
  type AgeFacts,
  type BuildCommunity,
  type BuildSchool,
  type CommuteFacts,
  type CountyCosts,
  type HighwayFacts,
  type NearestFacts,
  type OwnFacts,
  type SafetyFacts,
  type SoldFacts,
  type ValueFacts,
  type ZhviExtract,
  buildContext,
  buildProfile,
  mergeProfile,
} from '../../apps/web/lib/communities/profile-build.js';
import { milestones } from '../../apps/web/lib/listings/schools.js';
import { withoutDropped } from '../../apps/web/lib/review/facts.js';
import {
  type StoredCommunityProfile,
  communityProfileResearchSchema,
  communityProfileSchema,
} from '../../apps/web/lib/zod/community-profile.js';
import { factsInPlainWords } from './facts-in-plain-words.js';
import { translateLines } from './translate-new.js';

const here = dirname(fileURLToPath(import.meta.url));
const APPLY = process.argv.includes('--apply');
const ALL = process.argv.includes('--all');
const ALLOW_DROP = process.argv.includes('--allow-drop');
const SLUGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));

/** PostgREST caps a read at 1000 rows whatever the range asks for; page everything. */
const PAGE = 1000;
const WRITERS = 8;

type Row = BuildCommunity & { id: string; name: string; profile: unknown };

async function pageAll<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) throw new Error(`read failed: ${JSON.stringify(error)}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

function json<T>(file: string): T {
  return JSON.parse(readFileSync(join(here, file), 'utf8')) as T;
}

/** Key order is not meaning: jsonb hands a document back with its keys re-ordered. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** The researched document for a slug, or null. Exits on one that does not fit. */
function research(slug: string): Partial<StoredCommunityProfile> | null {
  const file = join(here, 'community-profiles', `${slug}.json`);
  if (!existsSync(file)) return null;
  const parsed = communityProfileResearchSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success) {
    console.error(`${file} does not fit the profile schema:`);
    for (const issue of parsed.error.issues) {
      console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exit(1);
  }
  return parsed.data;
}

async function readCosts(sb: SupabaseClient): Promise<Map<string, CountyCosts>> {
  const metrics = {
    property_tax_rate_pct: 'taxRatePct',
    electric_monthly_usd: 'electric',
    water_monthly_usd: 'water',
    trash_monthly_usd: 'trash',
  } as const;
  const rows = await pageAll<{
    area_key: string;
    metric: string;
    value: number;
    estimated: boolean;
  }>((from, to) =>
    sb
      .from('area_metrics')
      .select('area_key, metric, value, estimated')
      .eq('area_kind', 'county')
      .in('metric', Object.keys(metrics))
      .order('id')
      .range(from, to),
  );
  const costs = new Map<string, CountyCosts>();
  for (const r of rows) {
    const field = metrics[r.metric as keyof typeof metrics];
    if (!field) continue;
    const entry = costs.get(r.area_key) ?? {};
    entry[field] = { value: r.value, estimated: r.estimated };
    costs.set(r.area_key, entry);
  }
  return costs;
}

async function main() {
  if (!ALL && SLUGS.length === 0) {
    console.error('Usage: community:profile <slug> [<slug> …] | --all  [--apply]');
    process.exit(1);
  }

  const envPath = new URL('../../.env.local', import.meta.url);
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
    process.exit(1);
  }
  const sb = createClient(url, serviceKey);

  // Ranks are against everyone, so everyone is read even to build one profile.
  const [rows, schoolRows, costs, schoolPois] = await Promise.all([
    pageAll<Row>((from, to) =>
      sb
        .from('communities')
        .select(
          'id, slug, name, builder, city, county, lat, lng, residents_count, attributes, nextdoor_url, website, profile',
        )
        .eq('status', 'active')
        .order('id')
        .range(from, to),
    ),
    pageAll<{
      name: string;
      level: string | null;
      lat: number | null;
      lng: number | null;
      district: string | null;
      school_type: string | null;
      test_scores: unknown;
    }>((from, to) =>
      sb
        .from('k12_schools')
        .select('name, level, lat, lng, district, school_type, test_scores')
        .order('id')
        .range(from, to),
    ),
    readCosts(sb),
    // The schools a community's own place list names — what its film visits.
    pageAll<{ community_id: string; pois: { display_name: string } | null }>((from, to) =>
      sb
        .from('community_pois')
        .select('community_id, pois(display_name)')
        .eq('intent_bucket', 'schools')
        .order('community_id')
        .order('poi_id')
        .range(from, to)
        // Typed as an array by supabase-js; a to-one join returns one row.
        .returns<{ community_id: string; pois: { display_name: string } | null }[]>(),
    ),
  ]);
  const named = new Map<string, string[]>();
  for (const p of schoolPois) {
    if (!p.pois?.display_name) continue;
    named.set(p.community_id, [...(named.get(p.community_id) ?? []), p.pois.display_name]);
  }
  const communities = rows.map((c) => {
    const schoolNames = named.get(c.id);
    return schoolNames ? { ...c, schoolNames } : c;
  });

  // A school with no published score has no rank; it is left out of the ranking
  // rather than counted as last.
  const schools: BuildSchool[] = [];
  for (const s of schoolRows) {
    const m = milestones(s.test_scores as Parameters<typeof milestones>[0]);
    if (!m || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    if (s.level !== 'elementary' && s.level !== 'middle' && s.level !== 'high') continue;
    schools.push({
      name: s.name,
      level: s.level,
      lat: s.lat,
      lng: s.lng,
      pct: Math.round(m.pct),
      district: s.district,
      choice: s.school_type === 'charter' || /\bmagnet\b/i.test(s.name),
    });
  }

  const zhvi = json<ZhviExtract>('data/zhvi-ga.json');
  const events = new Map(
    Object.entries(
      json<Record<string, { source: string; events: StoredCommunityProfile['events'] }>>(
        'data/city-events.json',
      ),
    ).map(([city, v]) => [city, { source: v.source, events: v.events ?? [] }]),
  );
  // Looked up per community by `import-community-safety.ts`; absent until
  // someone has run it.
  const safety = existsSync(join(here, 'data/community-safety.json'))
    ? new Map(
        Object.entries(
          json<{ communities: Record<string, SafetyFacts> }>('data/community-safety.json')
            .communities,
        ),
      )
    : undefined;
  // Read from the counties' parcel records by `import-community-values.ts`.
  const values = existsSync(join(here, 'data/community-values.json'))
    ? new Map(
        Object.entries(
          json<{ communities: Record<string, ValueFacts> }>('data/community-values.json')
            .communities,
        ),
      )
    : undefined;
  // The age-restricted communities, each read off its own page (phase1245).
  const ages = existsSync(join(here, 'data/community-age.json'))
    ? new Map(
        Object.entries(
          json<{ communities: Record<string, AgeFacts> }>('data/community-age.json').communities,
        ),
      )
    : undefined;
  // Measured by `import-community-highway.ts`.
  const highways = existsSync(join(here, 'data/community-highway.json'))
    ? new Map(
        Object.entries(
          json<{ communities: Record<string, HighwayFacts> }>('data/community-highway.json')
            .communities,
        ),
      )
    : undefined;
  // Worked out by `import-community-commute.ts` (phase1095).
  const commutes = existsSync(join(here, 'data/community-commute.json'))
    ? (() => {
        const file = json<{ asOf: string; communities: Record<string, CommuteFacts['to']> }>(
          'data/community-commute.json',
        );
        return new Map(
          Object.entries(file.communities).map(([slug, to]) => [slug, { asOf: file.asOf, to }]),
        );
      })()
    : undefined;
  // Counted from FMLS closed sales by `build-community-facts.ts`.
  const slugOf = new Map(rows.map((c) => [c.id, c.slug]));
  const soldRows = await pageAll<{
    community_id: string;
    sales: number;
    window_from: string;
    kind_share: SoldFacts['kindShare'];
    built: SoldFacts['built'];
    sqft: SoldFacts['sqft'];
    lot_acres: SoldFacts['lotAcres'];
    dues_monthly: SoldFacts['duesMonthly'];
    amenity_share: SoldFacts['amenityShare'];
    beds: SoldFacts['beds'];
    feature_share: SoldFacts['featureShare'];
    price: SoldFacts['price'];
    schools: SoldFacts['schools'];
  }>((from, to) =>
    sb
      .from('community_home_facts')
      .select(
        'community_id, sales, window_from, kind_share, built, sqft, lot_acres, dues_monthly, amenity_share, beds, feature_share, price, schools',
      )
      .order('community_id')
      .range(from, to),
  );
  const sold = new Map<string, SoldFacts>(
    soldRows.flatMap((r) => {
      const slug = slugOf.get(r.community_id);
      return slug
        ? [
            [
              slug,
              {
                sales: r.sales,
                from: r.window_from,
                kindShare: r.kind_share,
                built: r.built,
                sqft: r.sqft,
                lotAcres: r.lot_acres,
                duesMonthly: r.dues_monthly,
                amenityShare: r.amenity_share,
                beds: r.beds,
                featureShare: r.feature_share,
                price: r.price,
                schools: r.schools,
              },
            ] as const,
          ]
        : [];
    }),
  );
  // Each city's middle sale under its own name (phase1101): the price of a
  // community with too few sales of its own.
  const cityRows = await pageAll<{
    sales: number;
    price: { mid: number };
    cities: { name: string } | null;
  }>((from, to) =>
    sb
      .from('city_home_facts')
      .select('sales, price, cities(name)')
      .order('city_id')
      .range(from, to)
      // A to-one join returns one row; supabase-js types it as an array.
      .returns<{ sales: number; price: { mid: number }; cities: { name: string } | null }[]>(),
  );
  const cityPrices = new Map(
    cityRows.flatMap((r) =>
      r.cities
        ? [[r.cities.name.trim().toLowerCase(), { mid: r.price.mid, sales: r.sales }] as const]
        : [],
    ),
  );
  // The pages this run is for — what is read a community at a time is read for these.
  const wanted = ALL ? rows : rows.filter((c) => SLUGS.includes(c.slug));

  // Researched lines about the place itself (phase1210): the pass over the
  // communities filmed before research was asked for them, and under it the
  // answer of a research run since. Research's lines win where it found any.
  const facts = new Map<string, OwnFacts>();
  if (existsSync(join(here, 'data/community-own-lines.json'))) {
    const file = json<{ communities: Record<string, unknown> }>('data/community-own-lines.json');
    for (const [slug, lines] of Object.entries(file.communities)) {
      const kept = cleanOwnLines(lines);
      if (kept.good.length + kept.watch.length > 0) facts.set(slug, kept);
    }
  }
  const PARSED = 'step_results->agent_research->agents->gemini_a->parsed';
  for (let i = 0; i < wanted.length; i += 100) {
    const ids = wanted.slice(i, i + 100).map((c) => c.id);
    const runs = await pageAll<{ community_id: string; good: unknown; watch: unknown }>(
      (from, to) =>
        sb
          .from('community_tour_runs')
          .select(`community_id, good:${PARSED}->good, watch:${PARSED}->watch`)
          .in('community_id', ids)
          .or(`${PARSED}->good.not.is.null,${PARSED}->watch.not.is.null`)
          .order('created_at')
          .order('id')
          .range(from, to)
          .returns<{ community_id: string; good: unknown; watch: unknown }[]>(),
    );
    // Oldest first, so a community's newest answer is the one left standing.
    for (const run of runs) {
      const slug = slugOf.get(run.community_id);
      const kept = cleanOwnLines({ good: run.good, watch: run.watch });
      if (slug && kept.good.length + kept.watch.length > 0) facts.set(slug, kept);
    }
  }
  // Where every fact was dropped a page has none, and that is no loss.
  const nothingWorth = new Set<string>();

  // What a reviewer dropped on /review (phase1288): a line as research wrote it
  // on a board not passed yet, or as it was reworded on a page already built.
  // So it is left out before the rewording and again after. After the sources
  // above, so that an older answer does not take a dropped line's place unread.
  const dropped = new Map<string, string[]>();
  for (const d of await pageAll<{ community_id: string; line: string }>((from, to) =>
    sb
      .from('community_facts_dropped')
      .select('community_id, line')
      .order('community_id')
      .order('line')
      .range(from, to)
      .returns<{ community_id: string; line: string }[]>(),
  )) {
    const slug = slugOf.get(d.community_id);
    if (slug) dropped.set(slug, [...(dropped.get(slug) ?? []), d.line]);
  }
  const leaveOut = () => {
    for (const [slug, lines] of dropped) {
      const all = facts.get(slug);
      if (!all) continue;
      const kept = withoutDropped(all, lines);
      if (kept) facts.set(slug, kept);
      else {
        facts.delete(slug);
        nothingWorth.add(slug);
      }
    }
  };
  leaveOut();

  // A page carries no fact that has not been put in plain words (phase1276).
  // Where that was not answered it keeps the facts it has, and the next build
  // asks again.
  const plain = await factsInPlainWords(
    wanted.flatMap((c) => {
      const lines = facts.get(c.slug);
      return lines ? [{ slug: c.slug, name: c.name, lines }] : [];
    }),
  );
  for (const c of wanted) {
    if (!facts.has(c.slug)) continue;
    const said = plain.get(c.slug) ?? (c.profile as StoredCommunityProfile | null)?.facts;
    if (said && said.good.length + said.watch.length > 0) facts.set(c.slug, said);
    else facts.delete(c.slug);
    if (plain.has(c.slug) && !facts.has(c.slug)) nothingWorth.add(c.slug);
  }
  leaveOut();

  // The nearest grocery and park among each community's researched places (phase1210).
  const nearest = new Map<string, NearestFacts>();
  for (let i = 0; i < wanted.length; i += 100) {
    const ids = wanted.slice(i, i + 100).map((c) => c.id);
    type Near = {
      community_id: string;
      distance_m: number | null;
      status: string;
      intent_bucket: string;
      pois: {
        display_name: string;
        primary_type: string | null;
        types: string[] | null;
        business_status: string | null;
      } | null;
    };
    const places = await pageAll<Near>((from, to) =>
      sb
        .from('community_pois')
        .select(
          'community_id, distance_m, status, intent_bucket, pois(display_name, primary_type, types, business_status)',
        )
        .in('community_id', ids)
        .order('community_id')
        .order('poi_id')
        .range(from, to)
        .returns<Near[]>(),
    );
    const byCommunity = new Map<string, NearRow[]>();
    for (const p of places) {
      if (!p.pois) continue;
      const list = byCommunity.get(p.community_id) ?? [];
      list.push({
        name: p.pois.display_name,
        primaryType: p.pois.primary_type,
        types: p.pois.types,
        distanceM: p.distance_m,
        bucket: p.intent_bucket,
        status: p.status,
        businessStatus: p.pois.business_status,
      });
      byCommunity.set(p.community_id, list);
    }
    for (const [id, list] of byCommunity) {
      const slug = slugOf.get(id);
      const found = nearestOf(list);
      if (slug && found.length > 0) nearest.set(slug, found);
    }
  }

  const ctx = buildContext({
    communities,
    schools,
    zhvi,
    costs,
    events,
    ...(safety ? { safety } : {}),
    ...(values ? { values } : {}),
    ...(highways ? { highways } : {}),
    ...(ages ? { ages } : {}),
    ...(commutes ? { commutes } : {}),
    facts,
    nearest,
    sold,
    cityPrices,
    asOf: new Date().toISOString().slice(0, 10),
  });
  console.log(
    `${communities.length} communities, ${schools.length} scored schools, ${zhvi.cities.length} cities (Zillow ${zhvi.asOf}), ${costs.size} counties`,
  );

  const targets = ALL ? communities : communities.filter((c) => SLUGS.includes(c.slug));
  const missing = ALL ? [] : SLUGS.filter((s) => !targets.some((c) => c.slug === s));
  if (missing.length > 0)
    throw new Error(`No active community with slug "${missing.join('", "')}"`);

  const writes: { id: string; slug: string; profile: StoredCommunityProfile | null }[] = [];
  const tally = new Map<string, number>();
  const bump = (k: string) => tally.set(k, (tally.get(k) ?? 0) + 1);
  let invalid = 0;
  for (const c of targets) {
    const researched = research(c.slug);
    const merged = mergeProfile(buildProfile(c, ctx), researched);
    let profile: StoredCommunityProfile | null = null;
    if (merged) {
      const parsed = communityProfileSchema.safeParse(merged);
      if (!parsed.success) {
        invalid += 1;
        if (invalid <= 10) {
          const issue = parsed.error.issues[0];
          console.warn(`  ${c.slug}: ${issue?.path.join('.')}: ${issue?.message}`);
        }
        continue;
      }
      profile = parsed.data;
    }
    bump(profile ? 'with a profile' : 'nothing to say');
    if (profile) {
      if (researched) bump('researched');
      for (const block of [
        'ranks',
        'homeValue',
        'words',
        'dues',
        'events',
        'links',
        'facts',
        'nearest',
      ] as const) {
        if (profile[block]) bump(block);
      }
      if (profile.homeValue?.holding) bump('holding cost');
      bump(`school district: ${profile.schoolDistrict ?? '(none)'}`);
      if (profile.verdict.good.length + profile.verdict.watch.length > 0) bump('verdict');
    }
    // A profile's `asOf` is today; it alone is not a reason to rewrite a row.
    const strip = (p: unknown) =>
      p && typeof p === 'object' ? canonical({ ...p, asOf: undefined }) : canonical(p ?? null);
    if (strip(profile) !== strip(c.profile)) writes.push({ id: c.id, slug: c.slug, profile });
  }

  const drops = writes.flatMap((w) => {
    const was = targets.find((c) => c.id === w.id)?.profile as StoredCommunityProfile | null;
    if (!was) return [];
    const lost = (['safety', 'highway', 'estimate', 'facts'] as const).filter(
      (b) => was[b] && !w.profile?.[b] && !(b === 'facts' && nothingWorth.has(w.slug)),
    ) as string[];
    const before = was.links?.length ?? 0;
    const after = w.profile?.links?.length ?? 0;
    if (after < before * 0.75) lost.push(`links ${before} → ${after}`);
    return lost.length > 0 ? [`  ${w.slug}: loses ${lost.join(', ')}`] : [];
  });

  for (const [k, n] of tally) console.log(`  ${k}: ${n}`);
  if (invalid > 0) console.warn(`  did not fit the schema, left as they are: ${invalid}`);
  console.log(`${writes.length} of ${targets.length} differ from what is stored`);
  if (!ALL) console.log(JSON.stringify(writes[0]?.profile ?? targets[0]?.profile, null, 2));

  if (!APPLY) {
    console.log('\nDRY RUN. Re-run with --apply to write.');
    return;
  }
  // Fail the run on a profile that would not fit rather than write the rest
  // and leave some pages on yesterday's figures unannounced.
  if (invalid > 0) throw new Error(`${invalid} profiles do not fit the schema; nothing written`);
  if (drops.length > 0 && !ALLOW_DROP) {
    for (const line of drops.slice(0, 20)) console.error(line);
    throw new Error(
      `${drops.length} pages would lose what they have — is this checkout behind main? Nothing written (--allow-drop to write anyway)`,
    );
  }

  let done = 0;
  const queue = [...writes];
  await Promise.all(
    Array.from({ length: WRITERS }, async () => {
      for (let w = queue.pop(); w; w = queue.pop()) {
        // `updated_at` is left alone: the row's own content did not change, and
        // 22,730 rows all "updated today" would bury the ones that really were.
        const { error } = await sb
          .from('communities')
          .update({ profile: w.profile })
          .eq('id', w.id);
        if (error) throw new Error(`${w.slug}: ${error.message}`);
        done += 1;
        if (done % 2000 === 0) console.log(`  ${done} written`);
      }
    }),
  );
  console.log(`wrote ${done} profiles`);
  translateLines(
    writes.map((w) => w.slug),
    'community',
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
