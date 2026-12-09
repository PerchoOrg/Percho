/**
 * Looks up the facts behind a community page's safety block and writes them to
 * `scripts/admin/data/community-safety.json`, which
 * `upsert-community-profile.ts` reads.
 *
 * Facts about the PLACE, and nothing else (owner 2026-11-22; the rule is in
 * `packages/shared/src/community-profile.ts`):
 *
 *   · the closest hospital that takes emergencies and the closest fire
 *     station OpenStreetMap knows of, straight-line from the community's
 *     point;
 *   · FEMA's flood zone at that point, from the National Flood Hazard Layer.
 *
 * No crime source is read here and none should be added.
 *
 * Both services are free and keyless: one OpenStreetMap request for the whole
 * batch, one FEMA request per community. This is for the communities named on
 * the command line (the ones with a film), not a crawl of all 22,730.
 *
 *   pnpm --filter @percho/web community:safety sawnee-village windward
 *
 * Re-running a slug replaces its entry. Then rebuild those profiles:
 *   pnpm --filter @percho/web community:profile sawnee-village windward --apply
 *
 * `--cities` does the same for every active city (phase371) and writes
 * `apps/web/lib/cities/city-safety.json`, which the city page reads directly:
 * the hospital and the fire station closest to the city's centre, each named
 * with its distance, as a community's are (it counted the stations within
 * five miles until the owner asked for the row to read like the others,
 * 2026-11-22). No flood zone — FEMA's is read at a point, and one
 * point says nothing about a city.
 * Since phase383 the same request also finds the closest police station, each
 * place's own website where OpenStreetMap carries one, the everyday places
 * around the centre (groceries, a warehouse club, a pharmacy, a park, a
 * library) and the websites of the schools around it — the last two go to
 * `apps/web/lib/cities/city-places.json` (owner 2026-11-24: "safety 有警察局
 * 或者别的吗 / convenient … 要生活上的方便 / 这些地方有官网的可以直接放链接").
 *
 * Phase384, the same day: a CITY's Safety is not its public buildings — every
 * city has a police station half a mile from its centre (owner: "哪个城市没有
 * 警察局 … 放综合安全评分 以及flood等自然因素 不要放些公共设施 对于community
 * 可以放一些设施"). `--cities` now writes `city-hazards.json` instead of
 * `city-safety.json`: FEMA's National Risk Index ratings — the composite and
 * each natural hazard — for the census tracts around the centre. The hospital
 * moves to the everyday places; the fire and police stations are not read for
 * a city any more. A community's facts (hospital, fire station, flood zone)
 * are unchanged.
 *   pnpm --filter @percho/web community:safety --cities
 *
 * `--cities --city <slug>` (phase863) does one city, active or not, and
 * writes its facts onto its row (`cities.page_data.hazards` / `.places`)
 * instead of the files — the pipeline's `page` step, so a city made by the
 * pipeline needs no commit to have them.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { type SafetyFacts, milesBetween } from '../../apps/web/lib/communities/profile-build.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, 'data/community-safety.json');
const CITY_FILE = join(here, '../../apps/web/lib/cities/city-hazards.json');
const CITY_PLACES_FILE = join(here, '../../apps/web/lib/cities/city-places.json');
const CITIES = process.argv.includes('--cities');
const SLUGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const AGENT = 'percho-admin/1.0 (hello@percho.co)';
/** Metres. A hospital further than this is not this community's hospital. */
const HOSPITAL_M = 30_000;
const FIRE_M = 15_000;

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Stored {
  asOf: string;
  communities: Record<string, SafetyFacts>;
}

async function flood(lat: number, lng: number): Promise<SafetyFacts['flood']> {
  const url = new URL(
    'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query',
  );
  url.search = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'FLD_ZONE,ZONE_SUBTY,SFHA_TF',
    returnGeometry: 'false',
    f: 'json',
  }).toString();
  // FEMA's server drops a connection now and then; the same request a few
  // seconds later goes through.
  let res: Response | undefined;
  for (let attempt = 0; attempt < 5 && !res?.ok; attempt++) {
    if (attempt > 0) await pause(3000 * attempt);
    res = await fetch(url, { headers: { 'User-Agent': AGENT } }).catch(() => undefined);
  }
  if (!res?.ok) throw new Error(`FEMA ${res?.status ?? 'unreachable'}`);
  const body = (await res.json()) as {
    features?: Array<{ attributes: { FLD_ZONE?: string; ZONE_SUBTY?: string; SFHA_TF?: string } }>;
  };
  const a = body.features?.[0]?.attributes;
  if (!a?.FLD_ZONE) return undefined;
  return { zone: a.FLD_ZONE, subtype: a.ZONE_SUBTY ?? '', sfha: a.SFHA_TF === 'T' };
}

interface Place {
  name: string;
  lat: number;
  lng: number;
  /** The place's own website, where OpenStreetMap carries one. */
  site?: string;
}

interface Element {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

/** One Overpass request. The instances shed load with a 429 / 502 / 504; the
 * next one, or the same one a few seconds later, answers. */
async function overpass(query: string): Promise<Element[]> {
  let status: number | undefined;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await pause(4000 * attempt);
    const res = await fetch(
      `${OVERPASS[attempt % OVERPASS.length]}?data=${encodeURIComponent(query)}`,
      {
        headers: { 'User-Agent': AGENT },
      },
    ).catch(() => undefined);
    status = res?.status;
    if (!res?.ok) continue;
    // An instance whose database is down answers 200 with an error page
    // (phase652: both did, and The View at Shiloh Ridge's cut stopped on it).
    const body = (await res.json().catch(() => null)) as { elements?: Element[] } | null;
    if (body?.elements) return body.elements;
    status = undefined;
  }
  throw new Error(`Overpass ${status ?? 'gave no data'}`);
}

/** A named element as a place, with its website when it is an https one. */
function placeOf(e: Element): Place | null {
  const at =
    e.center ?? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null);
  const name = e.tags?.name?.trim();
  // "Abbotts Bridge Unit;CRNRA - Abbotts Bridge Unit": two names in one tag, not a name.
  if (!at || !name || name.includes(';')) return null;
  const site = (e.tags?.website ?? e.tags?.['contact:website'])?.trim();
  return {
    name,
    lat: at.lat,
    lng: at.lon,
    ...(site?.startsWith('https://') ? { site } : {}),
  };
}

/** The box around every point, widened by `reachM`, as Overpass reads it. */
function boxAround(points: ReadonlyArray<{ lat: number; lng: number }>, reachM: number): string {
  const dLat = reachM / 111_000;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const dLng = dLat / Math.cos((Math.max(...lats) * Math.PI) / 180);
  return [
    Math.min(...lats) - dLat,
    Math.min(...lngs) - dLng,
    Math.max(...lats) + dLat,
    Math.max(...lngs) + dLng,
  ]
    .map((n) => n.toFixed(4))
    .join(',');
}

/**
 * A hospital an ambulance would go to. OSM marks an emergency room with
 * `emergency=yes`, but not on every hospital that has one — Northside Hospital
 * Duluth carries no such tag — so an untagged general hospital counts too, and
 * a rehabilitation, psychiatric or day-surgery place does not.
 */
function takesEmergencies(tags: Record<string, string | undefined>): boolean {
  if (tags.emergency === 'yes') return true;
  if (tags.emergency !== undefined) return false;
  return (
    tags.healthcare === 'hospital' &&
    tags['healthcare:speciality'] === undefined &&
    !/surgery cent|rehab|behaviou?ral|psychiatr|treatment/i.test(tags.name ?? '')
  );
}

/**
 * Every hospital and fire station around the communities asked for, in ONE
 * request. The public Overpass instances throttle hard — a request per
 * community took three minutes each — and the answer for a metro is small.
 */
async function places(
  points: ReadonlyArray<{ lat: number; lng: number }>,
): Promise<{ hospitals: Place[]; fire: Place[] }> {
  // Widened by the furthest a hospital may be.
  const box = boxAround(points, HOSPITAL_M);
  const query = `[out:json][timeout:90];(nwr["amenity"="hospital"](${box});nwr["amenity"="fire_station"](${box}););out center tags;`;
  const out: { hospitals: Place[]; fire: Place[] } = { hospitals: [], fire: [] };
  for (const e of await overpass(query)) {
    const place = placeOf(e);
    if (!place || !e.tags) continue;
    if (e.tags.amenity === 'fire_station') out.fire.push(place);
    else if (takesEmergencies(e.tags)) out.hospitals.push(place);
  }
  return out;
}

/** A community's closest: a name and a distance — its stored profile has no site. */
function closest(
  lat: number,
  lng: number,
  among: readonly Place[],
  withinM: number,
): { name: string; miles: number } | undefined {
  const near = nearest(lat, lng, among, withinM, 1)[0];
  return near ? { name: near.name, miles: near.miles } : undefined;
}

interface Near {
  name: string;
  miles: number;
  site?: string;
}

/** The `count` closest places, each name once (the nearer Publix, not both). */
function nearest(
  lat: number,
  lng: number,
  among: readonly Place[],
  withinM: number,
  count: number,
): Near[] {
  const seen = new Set<string>();
  return among
    .map((p) => ({ p, miles: milesBetween(lat, lng, p.lat, p.lng) }))
    .filter((x) => x.miles * 1609.34 <= withinM)
    .sort((a, b) => a.miles - b.miles)
    .filter((x) => !seen.has(x.p.name) && seen.add(x.p.name))
    .slice(0, count)
    .map(({ p, miles }) => ({
      name: p.name,
      miles: Math.max(0.1, Math.round(miles * 10) / 10),
      ...(p.site ? { site: p.site } : {}),
    }));
}

/** Everyday places further than this are not "around" the city's centre. */
const EVERYDAY_M = 12_000;
const SCHOOL_M = 20_000;
/** How many places of a kind the page's sheet lists. */
const EVERYDAY_COUNT = 5;

/** The page's everyday kinds, in its order, and the OSM tags each is read from. */
const EVERYDAY: ReadonlyArray<{
  kind: string;
  is: (t: Record<string, string | undefined>) => boolean;
}> = [
  // A chain's store (OSM's `brand`): the nearest "supermarket" to Cumming's
  // centre is a butcher's counter, which is not where the week's shopping is done.
  { kind: 'Groceries', is: (t) => t.shop === 'supermarket' && !!t.brand },
  // `shop=wholesale` is also restaurant suppliers; a household's are these three.
  {
    kind: 'Wholesale',
    is: (t) => t.shop === 'wholesale' && /costco|sam's club|bj's/i.test(t.name ?? ''),
  },
  { kind: 'Pharmacy', is: (t) => t.amenity === 'pharmacy' },
  { kind: 'Park', is: (t) => t.leisure === 'park' },
  { kind: 'Library', is: (t) => t.amenity === 'library' },
];

/** A school's name as the two sources can both spell it. */
const schoolKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bschool\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Everything the city page names around a city's centre, in ONE request (see
 * `places`): hospitals, everyday places and schools.
 */
async function cityPlaces(points: ReadonlyArray<{ lat: number; lng: number }>) {
  const box = boxAround(points, HOSPITAL_M);
  const query = `[out:json][timeout:120];(nwr["amenity"~"^(hospital|pharmacy|library|school)$"](${box});nwr["shop"~"^(supermarket|wholesale)$"](${box});nwr["leisure"="park"]["name"](${box}););out center tags;`;
  const out = {
    hospitals: [] as Place[],
    schools: [] as Place[],
    everyday: EVERYDAY.map((k) => ({ kind: k.kind, places: [] as Place[] })),
  };
  for (const e of await overpass(query)) {
    const place = placeOf(e);
    const tags = e.tags;
    if (!place || !tags) continue;
    if (tags.amenity === 'school') out.schools.push(place);
    else if (tags.amenity === 'hospital') {
      if (takesEmergencies(tags)) out.hospitals.push(place);
    } else EVERYDAY.forEach((k, i) => k.is(tags) && out.everyday[i]?.places.push(place));
  }
  return out;
}

/** Tracts this close to the centre are the city's — `build-city-schools.ts` draws schools about as far. */
const HAZARD_MILES = 3;
const NRI =
  'https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer/0/query';
/** FEMA's hazard codes the page names, as a buyer would say them. */
const HAZARDS: ReadonlyArray<readonly [code: string, label: string]> = [
  ['IFLD', 'Flood'],
  ['TRND', 'Tornado'],
  ['HAIL', 'Hail'],
  ['SWND', 'Strong wind'],
  ['LTNG', 'Lightning'],
  ['HRCN', 'Hurricane'],
  ['WNTW', 'Winter weather'],
  ['ISTM', 'Ice storm'],
  ['WFIR', 'Wildfire'],
  ['ERQK', 'Earthquake'],
  ['LNDS', 'Landslide'],
  ['HWAV', 'Heat wave'],
  ['CWAV', 'Cold wave'],
  ['DRGT', 'Drought'],
];
/** FEMA's five ratings, lowest first. Anything else ("No Rating", "Not Applicable") is not a rating. */
const RATINGS = [
  'Very Low',
  'Relatively Low',
  'Relatively Moderate',
  'Relatively High',
  'Very High',
];

/**
 * The rating most of the tracts carry; of two equally common, the higher — a
 * page that must round rounds toward the risk. Undefined when most tracts
 * have none.
 */
function commonRating(values: ReadonlyArray<string | null | undefined>): string | undefined {
  const rated = values.filter((v): v is string => !!v && RATINGS.includes(v));
  if (rated.length * 2 < values.length) return undefined;
  let best: string | undefined;
  let bestCount = 0;
  for (const r of RATINGS) {
    const n = rated.filter((v) => v === r).length;
    if (n > 0 && n >= bestCount) {
      best = r;
      bestCount = n;
    }
  }
  return best;
}

interface Hazards {
  /** FEMA's composite Risk Index rating. */
  overall: string;
  tracts: number;
  miles: number;
  /** "December 2025" */
  version: string;
  /** Each rated hazard, the highest first, then in the page's order. */
  rows: { label: string; rating: string }[];
}

/** FEMA's National Risk Index for the census tracts around a point. Free, keyless. */
async function hazards(lat: number, lng: number): Promise<Hazards | undefined> {
  const body = new URLSearchParams({
    where: '1=1',
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    distance: String(HAZARD_MILES),
    units: 'esriSRUnit_StatuteMile',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: ['NRI_VER', 'RISK_RATNG', ...HAZARDS.map(([code]) => `${code}_RISKR`)].join(','),
    returnGeometry: 'false',
    f: 'json',
  });
  let res: Response | undefined;
  for (let attempt = 0; attempt < 4 && !res?.ok; attempt++) {
    if (attempt > 0) await pause(3000 * attempt);
    res = await fetch(NRI, {
      method: 'POST',
      body,
      headers: { 'User-Agent': AGENT },
    }).catch(() => undefined);
  }
  if (!res?.ok) throw new Error(`FEMA NRI ${res?.status ?? 'unreachable'}`);
  const json = (await res.json()) as {
    features?: Array<{ attributes: Record<string, string | null> }>;
  };
  const tracts = (json.features ?? []).map((f) => f.attributes);
  const overall = commonRating(tracts.map((t) => t.RISK_RATNG));
  if (!overall) return undefined;
  const rows = HAZARDS.flatMap(([code, label]) => {
    const rating = commonRating(tracts.map((t) => t[`${code}_RISKR`]));
    return rating ? [{ label, rating }] : [];
  }).sort((a, b) => RATINGS.indexOf(b.rating) - RATINGS.indexOf(a.rating));
  return {
    overall,
    tracts: tracts.length,
    miles: HAZARD_MILES,
    version: tracts[0]?.NRI_VER ?? '',
    rows,
  };
}

/**
 * The websites of the schools around a point, by `schoolKey`. A name two
 * schools in reach share is left out: the page would link one of them wrongly.
 */
function schoolSites(lat: number, lng: number, schools: readonly Place[]): Record<string, string> {
  const near = schools.filter((p) => milesBetween(lat, lng, p.lat, p.lng) * 1609.34 <= SCHOOL_M);
  const count = new Map<string, number>();
  for (const p of near) count.set(schoolKey(p.name), (count.get(schoolKey(p.name)) ?? 0) + 1);
  return Object.fromEntries(
    near
      .flatMap((p) =>
        p.site && count.get(schoolKey(p.name)) === 1 ? [[schoolKey(p.name), p.site] as const] : [],
      )
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

/** Written after every community, so a run that dies keeps what it found. */
function save(stored: Stored) {
  stored.asOf = new Date().toISOString().slice(0, 10);
  // Slugs in order, so a re-run's diff is the entries that changed.
  stored.communities = Object.fromEntries(
    Object.entries(stored.communities).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(FILE, `${JSON.stringify(stored, null, 2)}\n`);
}

async function main() {
  if (SLUGS.length === 0 && !CITIES) {
    console.error('Usage: community:safety <slug> [<slug> …] | --cities');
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
  if (CITIES) {
    const only = (() => {
      const i = process.argv.indexOf('--city');
      return i >= 0 ? process.argv[i + 1] : undefined;
    })();
    const query = sb.from('cities').select('slug, lat, lng, page_data');
    const { data: rows, error: cityError } = await (only
      ? query.eq('slug', only)
      : query.eq('status', 'active'));
    if (cityError) throw new Error(`read failed: ${JSON.stringify(cityError)}`);
    const cities = (rows ?? []).flatMap((c) =>
      typeof c.lat === 'number' && typeof c.lng === 'number'
        ? [{ slug: c.slug as string, lat: c.lat, lng: c.lng }]
        : [],
    );
    const around = await cityPlaces(cities);
    const out: Record<string, Hazards> = {};
    const nearby: Record<
      string,
      { everyday: { kind: string; places: Near[] }[]; schoolSites: Record<string, string> }
    > = {};
    for (const c of cities.sort((a, b) => a.slug.localeCompare(b.slug))) {
      const risk = await hazards(c.lat, c.lng);
      if (risk) out[c.slug] = risk;
      const hospitals = nearest(c.lat, c.lng, around.hospitals, HOSPITAL_M, 2);
      const everyday = [
        ...around.everyday.map((k) => ({
          kind: k.kind,
          places: nearest(c.lat, c.lng, k.places, EVERYDAY_M, EVERYDAY_COUNT),
        })),
        { kind: 'Hospital', places: hospitals },
      ].filter((k) => k.places.length > 0);
      nearby[c.slug] = { everyday, schoolSites: schoolSites(c.lat, c.lng, around.schools) };
      console.log(
        `  ${c.slug}: ${risk ? `${risk.overall} over ${risk.tracts} tracts · ${risk.rows.map((r) => `${r.label} ${r.rating}`).join(', ')}` : 'no risk rating'}`,
      );
      console.log(
        `    ${everyday.map((k) => `${k.kind}: ${k.places[0]?.name} ${k.places[0]?.miles} mi`).join(' · ')} · ${Object.keys(nearby[c.slug]?.schoolSites ?? {}).length} school sites`,
      );
    }
    const asOf = new Date().toISOString().slice(0, 10);
    if (only) {
      const before = ((rows ?? [])[0]?.page_data ?? {}) as Record<string, unknown>;
      const { error: writeError } = await sb
        .from('cities')
        .update({
          page_data: {
            ...before,
            ...(out[only] ? { hazards: out[only] } : {}),
            ...(nearby[only] ? { places: nearby[only] } : {}),
            as_of: asOf,
          },
        })
        .eq('slug', only);
      if (writeError) throw new Error(`write failed: ${JSON.stringify(writeError)}`);
      console.log(`Wrote ${only}'s hazards and everyday places to its row`);
      return;
    }
    writeFileSync(CITY_FILE, `${JSON.stringify({ asOf, cities: out }, null, 2)}\n`);
    writeFileSync(CITY_PLACES_FILE, `${JSON.stringify({ asOf, cities: nearby }, null, 2)}\n`);
    console.log(`Wrote ${Object.keys(out).length} cities to ${CITY_FILE}`);
    return;
  }
  const { data, error } = await sb.from('communities').select('slug, lat, lng').in('slug', SLUGS);
  if (error) throw new Error(`read failed: ${JSON.stringify(error)}`);

  const stored: Stored = existsSync(FILE)
    ? (JSON.parse(readFileSync(FILE, 'utf8')) as Stored)
    : { asOf: '', communities: {} };
  const found = SLUGS.flatMap((slug) => {
    const c = data?.find((r) => r.slug === slug);
    if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') {
      console.warn(`  ${slug}: no such community, or it has no point — skipped`);
      return [];
    }
    return [{ slug, lat: c.lat as number, lng: c.lng as number }];
  });
  if (found.length === 0) return;
  const around = await places(found);
  console.log(
    `  ${around.hospitals.length} hospitals, ${around.fire.length} fire stations in reach`,
  );
  for (const c of found) {
    const zone = await flood(c.lat, c.lng);
    const hospital = closest(c.lat, c.lng, around.hospitals, HOSPITAL_M);
    const fire = closest(c.lat, c.lng, around.fire, FIRE_M);
    const facts: SafetyFacts = {
      ...(hospital ? { hospital } : {}),
      ...(fire ? { fire } : {}),
      ...(zone ? { flood: zone } : {}),
    };
    stored.communities[c.slug] = facts;
    console.log(
      `  ${c.slug}: ${hospital ? `${hospital.name} ${hospital.miles} mi` : 'no hospital'} · ${fire ? `${fire.name} ${fire.miles} mi` : 'no fire station'} · ${zone ? `zone ${zone.zone} (${zone.subtype || '—'})` : 'no flood zone'}`,
    );
    save(stored);
    await pause(500);
  }
  console.log(`Wrote ${Object.keys(stored.communities).length} communities to ${FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
