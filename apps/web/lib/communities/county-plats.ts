/**
 * The metro counties' recorded-plat SUBDIVISION layers (ArcGIS REST), and the
 * outline of one named subdivision around a point.
 *
 * The table was `scripts/admin/import-county-subdivisions.ts`'s, which still
 * bulk-imports from it. phase448.2 added `platOutline`: when an agent adds a
 * place Percho does not have, the place starts as the agent's circle and the
 * server asks the county for a plat of that name nearby — owner 2026-11-29,
 * of replacing the circle with the county's outline: 「这一步也要自动做」.
 */
import { nameMatch } from '../agent-films/rules';
import type { GeoJsonPolygonLike, Ring } from '../geo/point-in-polygon';
import { cleanName, squash } from './naming';

/**
 * One county's plat layer. All six metro counties publish ArcGIS REST, so the
 * only thing that varies is the URL, which field holds the name, and how the
 * layer marks a polygon as residential.
 *
 * Verified 2026-09-07; feature counts are that day's.
 */
export type CountyLayer = {
  county: string;
  url: string;
  nameField: string;
  /** Values of `codeField` that are somewhere a person lives. */
  residential?: { codeField: string; keep: string[] };
};

export const LAYERS: Record<string, CountyLayer> = {
  // 8,796 polygons. The only county that pre-splits name from phase (DEVNAME +
  // DEVDESC), which is why it is the reference implementation.
  gwinnett: {
    county: 'Gwinnett',
    url: 'https://gis3.gwinnettcounty.com/mapvis/rest/services/accela/agis_gwinnett/MapServer/23',
    nameField: 'DEVNAME',
    // Drops APARTMENT (rentals), OFFICE/CONDO, OTHER (commercial centres),
    // Mobilehome and the 138 uncoded rows: 8,796 → 8,492 phases.
    residential: { codeField: 'LCODE', keep: ['SUBDIV', 'TOWNHOME', 'CONDO'] },
  },
  // 8,719 polygons. No land-use code; the junk is names like '1ST FLOOR' and
  // '2ND FLOOR', condo floors recorded as subdivisions, which `cleanName`
  // drops for being under three characters of real name — they are caught by
  // the numeric-name guard instead.
  cobb: {
    county: 'Cobb',
    url: 'https://gis.cobbcounty.gov/gisserver/rest/services/cobbpublic/Parcels/MapServer/2',
    nameField: 'SUBDIVNAME',
  },
  // 6,281 polygons, phase inside the name ('CREEK PARK HILLS UNIT 9').
  dekalb: {
    county: 'DeKalb',
    url: 'https://dcgis.dekalbcountyga.gov/mapping/rest/services/Subdivision/FeatureServer/0',
    nameField: 'SUBDIV_NAME',
  },
  // 3,964 polygons, mostly whole subdivisions already. Its service says the
  // data is for 'your personal use'; owner accepted that wording 2026-09-07.
  fulton: {
    county: 'Fulton',
    url: 'https://services1.arcgis.com/AQDHTHDrZzfsFsB5/arcgis/rest/services/LandBase_Subdivisions/FeatureServer/0',
    nameField: 'SubdivName',
  },
  // 2,743 polygons, phase inside the name.
  forsyth: {
    county: 'Forsyth',
    url: 'https://geo.forsythco.com/gisworkflow/rest/services/Public/Subdivisions/FeatureServer/0',
    nameField: 'CNVYNAME',
  },
  // NOT Cherokee: its polygon layer has 1,011 rows against 94,657 parcels
  // carrying a subdivision name, so it needs a parcel dissolve, not this.
};

/** One plat polygon from a layer, its name as the recorder wrote it. */
export type PlatFeature = { name: string; geometry: GeoJsonPolygonLike };

function ringsOf(g: GeoJsonPolygonLike): Ring[][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

/** Outer-ring area in squared degrees — a rank between nearby plats, not a measure. */
function areaOf(g: GeoJsonPolygonLike): number {
  let sum = 0;
  for (const poly of ringsOf(g)) {
    const ring = poly[0] ?? [];
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1 = 0, y1 = 0] = ring[i] ?? [];
      const [x2 = 0, y2 = 0] = ring[i + 1] ?? [];
      a += x1 * y2 - x2 * y1;
    }
    sum += Math.abs(a) / 2;
  }
  return sum;
}

/** "STONEBRIER AT SUGARLOAF" is a section of what the agent called "Sugarloaf". */
function isSectionOf(typed: string, name: string): boolean {
  const parts = name.split(/\s+(?:AT|OF)\s+/i);
  if (parts.length < 2) return false;
  const after = parts.slice(1).join(' ');
  return nameMatch(typed, after).recall === 1 && nameMatch(typed, parts[0] ?? '').recall === 0;
}

/**
 * The plat the agent's name means, as one MultiPolygon of all its phases, or
 * null. Plats are filed per phase and pod ("St. Ives Country Club Pod 14",
 * "St Ives Country Club Pods 3B & 1"), so features are grouped by
 * `cleanName`, punctuation ignored. A group qualifies only when every word the
 * agent typed is in it and they are at least half of its words (`nameMatch`:
 * recall 1, precision ≥ 0.5) — an outline from the wrong subdivision is worse
 * than the agent's own circle.
 *
 * "X at Y" / "X of Y" with the agent's words in Y is a section of Y
 * ("Stonebrier at Sugarloaf", "The Pearl at St. Ives") and never the answer.
 * Among the rest, the closest name wins, then the largest outline: "St Ives"
 * is St. Ives Country Club, not St. Ives Memory Care inside it.
 */
export function pickPlat(
  typed: string,
  features: readonly PlatFeature[],
): { name: string; boundary: { type: 'MultiPolygon'; coordinates: Ring[][] } } | null {
  const groups = new Map<string, { name: string; geoms: GeoJsonPolygonLike[] }>();
  for (const f of features) {
    const name = cleanName(f.name);
    if (!name) continue;
    const g = groups.get(squash(name)) ?? { name, geoms: [] };
    g.geoms.push(f.geometry);
    groups.set(squash(name), g);
  }
  let best: { name: string; geoms: GeoJsonPolygonLike[]; precision: number; area: number } | null =
    null;
  for (const { name, geoms } of groups.values()) {
    const { recall, precision } = nameMatch(typed, name);
    if (recall < 1 || precision < 0.5 || isSectionOf(typed, name)) continue;
    const area = geoms.reduce((sum, g) => sum + areaOf(g), 0);
    if (
      !best ||
      precision > best.precision ||
      (precision === best.precision && area > best.area)
    )
      best = { name, geoms, precision, area };
  }
  if (!best) return null;
  return {
    name: best.name,
    boundary: { type: 'MultiPolygon', coordinates: best.geoms.flatMap(ringsOf) },
  };
}

/** How far around the pin to ask: a plat's phases can sit 2 km apart. */
const SEARCH_M = 2_000;

/**
 * The county outline for a place an agent named and pinned, or null when no
 * county layer has a plat of that name within 2 km — the agent's circle then
 * stays. Every layer is asked at once and any that fails or is slow (6 s) is
 * skipped: this runs while the agent waits to send.
 */
export async function platOutline(
  typed: string,
  at: { lat: number; lng: number },
): Promise<ReturnType<typeof pickPlat>> {
  const dLat = SEARCH_M / 111_320;
  const dLng = SEARCH_M / (111_320 * Math.cos((at.lat * Math.PI) / 180));
  const envelope = [at.lng - dLng, at.lat - dLat, at.lng + dLng, at.lat + dLat].join(',');
  const pages = await Promise.all(
    Object.values(LAYERS).map(async (layer) => {
      const where = layer.residential
        ? `${layer.residential.codeField} IN (${layer.residential.keep.map((k) => `'${k}'`).join(',')})`
        : '1=1';
      const url =
        `${layer.url}/query?where=${encodeURIComponent(where)}` +
        `&geometry=${envelope}&geometryType=esriGeometryEnvelope&inSR=4326` +
        '&spatialRel=esriSpatialRelIntersects' +
        `&outFields=${layer.nameField}&returnGeometry=true&outSR=4326&geometryPrecision=6&f=geojson`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(6_000) });
        if (!res.ok) return [];
        const page = (await res.json()) as {
          features?: { properties?: Record<string, unknown>; geometry?: GeoJsonPolygonLike | null }[];
        };
        return (page.features ?? []).flatMap((f) => {
          const name = f.properties?.[layer.nameField];
          return typeof name === 'string' && f.geometry ? [{ name, geometry: f.geometry }] : [];
        });
      } catch {
        return [];
      }
    }),
  );
  return pickPlat(typed, pages.flat());
}
