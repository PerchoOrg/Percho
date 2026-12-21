/**
 * Works out each community's drive to the four places of work — Downtown
 * Atlanta, Buckhead, Perimeter Center, the airport — off-peak and at rush
 * hour, and writes it to `scripts/admin/data/community-commute.json`, which
 * `upsert-community-profile.ts` turns into the profile's `commute` block.
 * Search's "Close to work" finds communities by the rush-hour figure.
 *
 * Why (phase1095): the owner, 2026-12-21, on the minutes to a highway
 * on-ramp Search had offered — 「对于一个外州的的人 完全是噪音 甚至本地人会真的
 * 在意高速本身吗 我在意的是堵不堵车 上班时长」. He asked for every community to
 * be measured, and not through Google (不要调用Google): Google's traffic-aware
 * routes cost a little per call, every place again.
 *
 * So nothing here is bought and nothing is guessed. The traffic is Google's,
 * already paid for once per city: each city page holds its drives to the same
 * four places, measured a Tuesday at 10:00 and at 08:00 (`city:drives`,
 * phase865). A community's own drive is OpenStreetMap's free-flow route
 * (OSRM's public demo server, as `community:highway` uses it — batched, a
 * few requests a run). How the two are put together, and how close it comes
 * when each measured city is worked out from the others, is
 * `apps/web/lib/communities/commute.ts`; the run prints that check again.
 *
 *   pnpm --filter @percho/web community:commute edinburgh windward
 *   pnpm --filter @percho/web community:commute --filmed          # every filmed community
 *   pnpm --filter @percho/web community:commute --filmed --dry    # print, write nothing
 *
 * Re-running a slug replaces its entry. Then rebuild those profiles:
 *   pnpm --filter @percho/web community:profile edinburgh windward --apply
 *
 * A community with no measured city within 25 miles (Fripp Island, South
 * Carolina) gets no entry: the four places are Atlanta's.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WorkPlace } from '@percho/shared/community-profile';
import { createClient } from '@supabase/supabase-js';
import {
  ANCHOR_PLACE,
  type Drives,
  type FreeFlow,
  METHOD_NAMES,
  type MeasuredCity,
  type Point,
  estimate,
  fitFactors,
  leaveOneOut,
  measuredFrom,
} from '../../apps/web/lib/communities/commute.js';
import { ANCHORS } from '../../apps/web/lib/poi/tour-steps/city-profile.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, 'data/community-commute.json');
const ARGS = process.argv.slice(2);
const FILMED = ARGS.includes('--filmed');
const DRY = ARGS.includes('--dry');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
const AGENT = 'percho-admin/1.0 (hello@percho.co)';
/** Points routed per OSRM request: the demo server takes a hundred coordinates, the four places among them. */
const BATCH = 90;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Stored {
  asOf: string;
  method: string;
  communities: Record<string, Drives>;
}

const METRO = ANCHORS.GA;
if (!METRO) throw new Error('no drive anchors for GA');
const PLACES: Array<{ place: WorkPlace; lat: number; lng: number }> = METRO.places.flatMap((a) => {
  const place = ANCHOR_PLACE[a.name];
  return place ? [{ place, lat: a.lat, lng: a.lng }] : [];
});

/** Free-flow minutes from each point to each place, one OSRM table request per `BATCH` points. */
async function freeFlow(points: readonly Point[]): Promise<FreeFlow[]> {
  const out: FreeFlow[] = [];
  for (let i = 0; i < points.length; i += BATCH) {
    if (i > 0) await pause(1500);
    const part = points.slice(i, i + BATCH);
    const coords = [...part, ...PLACES].map((p) => `${p.lng},${p.lat}`).join(';');
    const sources = part.map((_, k) => k).join(';');
    const destinations = PLACES.map((_, k) => part.length + k).join(';');
    const res = await fetch(
      `https://router.project-osrm.org/table/v1/driving/${coords}?sources=${sources}&destinations=${destinations}&annotations=duration`,
      { headers: { 'User-Agent': AGENT } },
    );
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const body = (await res.json()) as { durations?: Array<Array<number | null>> };
    for (let k = 0; k < part.length; k++) {
      const row = body.durations?.[k] ?? [];
      const ff: FreeFlow = {};
      PLACES.forEach((p, j) => {
        const seconds = row[j];
        if (typeof seconds === 'number') ff[p.place] = seconds / 60;
      });
      out.push(ff);
    }
  }
  return out;
}

function loadEnv() {
  const envPath = new URL('../../.env.local', import.meta.url);
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

async function main() {
  if (SLUGS.length === 0 && !FILMED) {
    console.error('Usage: community:commute <slug> [<slug> …] | --filmed  [--dry]');
    process.exit(1);
  }
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
    process.exit(1);
  }
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  let slugs = SLUGS;
  if (FILMED) {
    const ids = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('tour_assemblies')
        .select('community_id')
        .eq('status', 'ready')
        .order('id')
        .range(from, from + 999);
      if (error) throw new Error(`films: ${error.message}`);
      for (const f of data ?? []) if (f.community_id) ids.add(f.community_id);
      if (!data || data.length < 1000) break;
    }
    const found: string[] = [];
    const all = [...ids];
    for (let i = 0; i < all.length; i += 200) {
      const { data, error } = await sb
        .from('communities')
        .select('slug')
        .in('id', all.slice(i, i + 200));
      if (error) throw new Error(`communities: ${error.message}`);
      found.push(...(data ?? []).map((c) => c.slug));
    }
    slugs = [...new Set([...slugs, ...found])];
  }

  const communities: Array<Point & { slug: string }> = [];
  for (let i = 0; i < slugs.length; i += 200) {
    const { data, error } = await sb
      .from('communities')
      .select('slug, lat, lng')
      .in('slug', slugs.slice(i, i + 200));
    if (error) throw new Error(`communities: ${error.message}`);
    for (const c of data ?? []) {
      if (typeof c.lat === 'number' && typeof c.lng === 'number') {
        communities.push({ slug: c.slug, lat: c.lat, lng: c.lng });
      }
    }
  }
  for (const slug of slugs) {
    if (!communities.some((c) => c.slug === slug))
      console.warn(`  ${slug}: no such community, or no point — skipped`);
  }

  // The measured cities: every city page with drive minutes in the metro's state.
  const { data: rows, error } = await sb
    .from('cities')
    .select('name, state, lat, lng, profile')
    .eq('state', 'GA');
  if (error) throw new Error(`cities: ${error.message}`);
  const measuredRows = (rows ?? []).flatMap((c) => {
    const ga = (c.profile as { gettingAround?: unknown } | null)?.gettingAround;
    if (typeof c.lat !== 'number' || typeof c.lng !== 'number' || !Array.isArray(ga)) return [];
    const measured = measuredFrom(
      ga.filter(
        (r): r is { label: string; minutes?: { min: number; max: number } } =>
          typeof r === 'object' &&
          r !== null &&
          typeof (r as { label?: unknown }).label === 'string',
      ),
    );
    return Object.keys(measured).length > 0
      ? [{ name: c.name, lat: c.lat, lng: c.lng, measured }]
      : [];
  });
  const cityFlow = await freeFlow(measuredRows);
  const cities: MeasuredCity[] = measuredRows.map((c, i) => ({
    ...c,
    freeFlow: cityFlow[i] ?? {},
  }));
  console.error(
    `[commute] ${cities.length} measured cities; worked out from the others, minutes off by:`,
  );
  for (const r of leaveOneOut(cities)) {
    console.error(
      `  ${METHOD_NAMES[r.method].padEnd(36)} ${r.hour.padEnd(8)} median ${r.median.toFixed(1)}, 90th ${r.p90.toFixed(1)}`,
    );
  }

  const factors = fitFactors(cities);
  await pause(1500);
  const flows = await freeFlow(communities);
  const stored: Stored = existsSync(FILE)
    ? (JSON.parse(readFileSync(FILE, 'utf8')) as Stored)
    : { asOf: '', method: '', communities: {} };
  let written = 0;
  communities.forEach((c, i) => {
    delete stored.communities[c.slug];
    const drives = estimate({ ...c, freeFlow: flows[i] ?? {} }, cities, factors);
    if (Object.keys(drives).length === 0) {
      console.warn(`  ${c.slug}: no measured city within reach — left out`);
      return;
    }
    stored.communities[c.slug] = drives;
    written += 1;
    if (SLUGS.length > 0 && SLUGS.length <= 10) {
      console.error(
        `  ${c.slug}: ${Object.entries(drives)
          .map(([p, d]) => `${p} ${d.offPeak}–${d.rush}`)
          .join(', ')}`,
      );
    }
  });
  stored.asOf = new Date().toISOString().slice(0, 10);
  stored.method =
    'OSRM free-flow from the community, moved onto the two nearest city pages measured with Google traffic (Tue 10:00 / 08:00)';
  stored.communities = Object.fromEntries(
    Object.entries(stored.communities).sort(([a], [b]) => a.localeCompare(b)),
  );
  if (DRY) {
    console.error(`[commute] dry run — ${written} communities worked out, nothing written.`);
    return;
  }
  writeFileSync(FILE, `${JSON.stringify(stored, null, 2)}\n`);
  console.error(
    `[commute] ${written} worked out; ${Object.keys(stored.communities).length} in ${FILE}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
