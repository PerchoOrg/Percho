/**
 * Writes `scripts/admin/data/osm-region.json`: the on-ramps, hospitals, fire
 * stations, schools and everyday places of Georgia and a margin around it,
 * which `community:highway` and `community:safety` read instead of a public
 * server (phase1145; why is in `apps/web/lib/communities/osm-region.ts`).
 *
 * Run by hand every few months, or when an interchange or a hospital has opened:
 *
 *   pnpm --filter @percho/web osm:region
 *   pnpm --filter @percho/web osm:region seattle   # → osm-region-seattle.json (phase1454)
 *
 * The source is Postpass, Geofabrik's free and keyless copy of OpenStreetMap
 * in a database — the same map Overpass answers from. It is asked one degree
 * square at a time, one request after another: the whole state at once runs
 * past its time limit. Nothing but this script calls it.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type Box,
  type DrawnRoad,
  EVERYDAY,
  type NamedPoint,
  type OsmRegion,
  type Tags,
  namedPoint,
  rampsOf,
  takesEmergencies,
} from '../../apps/web/lib/communities/osm-region.js';

const POSTPASS = 'https://postpass.geofabrik.de/api/interpreter';
const AGENT = 'percho-admin/1.0 (hello@percho.co)';
/**
 * Each region's square degrees, and its file. Georgia, and past every border at
 * least as far as a hospital is looked for; and the country around Seattle,
 * for the cities filmed there (phase1454).
 */
const REGIONS: Readonly<Record<string, { file: string; area: Box }>> = {
  georgia: { file: 'osm-region.json', area: { s: 30, w: -86, n: 36, e: -80 } },
  seattle: { file: 'osm-region-seattle.json', area: { s: 47, w: -123, n: 49, e: -121 } },
};
const REGION = REGIONS[process.argv[2] ?? 'georgia'];
if (!REGION) throw new Error(`Usage: osm:region [${Object.keys(REGIONS).join(' | ')}]`);
const AREA = REGION.area;
const FILE = join(dirname(fileURLToPath(import.meta.url)), 'data', REGION.file);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ask<T>(sql: string): Promise<T[]> {
  let why = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await pause(10_000 * attempt);
    try {
      const res = await fetch(POSTPASS, {
        method: 'POST',
        headers: { 'User-Agent': AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ 'options[geojson]': 'false', data: sql }),
        signal: AbortSignal.timeout(120_000),
      });
      const body = (await res.json()) as { result?: T[] };
      if (res.ok && body.result) return body.result;
      why = `${res.status}`;
    } catch (e) {
      why = e instanceof Error ? e.message : String(e);
    }
  }
  // A square left out would read as "no hospital here": no file at all instead.
  throw new Error(`Postpass ${why}`);
}

/** The tags the file is sorted by; each is a column of its row, under its own name. */
const TAGS = [
  'amenity',
  'shop',
  'leisure',
  'name',
  'brand',
  'emergency',
  'healthcare',
  'healthcare:speciality',
  'website',
  'contact:website',
];

interface PlaceRow {
  osm_type: string;
  osm_id: number;
  lat: number;
  lng: number;
  [tag: string]: string | number | null;
}

interface RoadRow {
  osm_id: number;
  kind: 'motorway' | 'motorway_link';
  ref: string | null;
  line: string;
}

/** A metre is enough for a distance in tenths of a mile. */
const at = (n: number) => Math.round(n * 1e5) / 1e5;
const byPlace = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  a.lat - b.lat || a.lng - b.lng;

const oneLine = (entry: string) => JSON.stringify(JSON.parse(entry));

async function main() {
  // By OSM id: what crosses a square's edge is answered in both.
  const places = new Map<string, PlaceRow>();
  const roads = new Map<number, RoadRow>();
  for (let lat = AREA.s; lat < AREA.n; lat++) {
    for (let lng = AREA.w; lng < AREA.e; lng++) {
      const inSquare = `geom && ST_MakeEnvelope(${lng},${lat},${lng + 1},${lat + 1},4326)`;
      for (const p of await ask<PlaceRow>(
        `SELECT osm_type, osm_id, ${TAGS.map((t) => `tags->>'${t}' AS "${t}"`).join(', ')}, ST_Y(ST_Centroid(ST_Envelope(geom))) AS lat, ST_X(ST_Centroid(ST_Envelope(geom))) AS lng FROM postpass_pointpolygon WHERE (tags->>'amenity' IN ('hospital','fire_station','school','pharmacy','library') OR tags->>'shop' IN ('supermarket','wholesale') OR tags->>'leisure'='park') AND tags->>'name' IS NOT NULL AND ${inSquare}`,
      ))
        places.set(`${p.osm_type}${p.osm_id}`, p);
      for (const r of await ask<RoadRow>(
        `SELECT osm_id, tags->>'highway' AS kind, tags->>'ref' AS ref, ST_AsGeoJSON(geom) AS line FROM postpass_line WHERE (tags->>'highway'='motorway' OR tags->>'highway'='motorway_link') AND ${inSquare}`,
      ))
        roads.set(r.osm_id, r);
      console.log(`  ${lat}, ${lng}: ${places.size} places, ${roads.size} roads so far`);
    }
  }

  const drawn = (kind: RoadRow['kind']): DrawnRoad[] =>
    [...roads.values()]
      .filter((r) => r.kind === kind)
      .map((r) => {
        const g = JSON.parse(r.line) as { type: string; coordinates: unknown };
        return {
          ref: r.ref,
          points: (g.type === 'MultiLineString'
            ? (g.coordinates as [number, number][][]).flat()
            : g.coordinates) as [number, number][],
        };
      });
  const named = (keep: (t: Tags) => boolean): NamedPoint[] =>
    [...places.values()]
      .filter((p) => keep(p as Tags))
      .flatMap((p) => namedPoint(p as Tags, at(p.lat), at(p.lng)) ?? [])
      .sort(byPlace);

  const region: OsmRegion = {
    asOf: new Date().toISOString().slice(0, 10),
    area: AREA,
    ramps: rampsOf(drawn('motorway_link'), drawn('motorway'))
      .map((r) => ({ ...r, lat: at(r.lat), lng: at(r.lng) }))
      .sort(byPlace),
    hospitals: named((t) => t.amenity === 'hospital' && takesEmergencies(t)),
    fire: named((t) => t.amenity === 'fire_station'),
    schools: named((t) => t.amenity === 'school'),
    everyday: EVERYDAY.map((k) => ({ kind: k.kind, places: named(k.is) })),
  };
  // One entry a line, so a re-run's diff is what changed on the map.
  writeFileSync(
    FILE,
    `${JSON.stringify(region, null, 1).replace(/\{\n\s+"(name|lat)"[^}]*\}/g, oneLine)}\n`,
  );
  console.log(
    `${region.ramps.length} on-ramps, ${region.hospitals.length} hospitals, ${region.fire.length} fire stations, ${region.schools.length} schools, ${region.everyday.map((k) => `${k.places.length} ${k.kind}`).join(', ')} → ${FILE}`,
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
