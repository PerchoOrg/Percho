/**
 * Greater Atlanta as the Agents page shows it (phase1623; owner, 2026-12-31:
 * 「能不能换成大亚特兰大地区」): its counties in white, a small green dot for each
 * neighborhood, a larger orange one where there is a tour. PURE — drawn by
 * `scripts/admin/build-site-coverage.ts`, kept in `site_coverage.map`.
 */
import shapeFile from '@/data/metro-county-shapes.json';
import { type GeoJsonPolygonLike, pointInPolygon } from '@/lib/geo/point-in-polygon';

export interface Point {
  lng: number;
  lat: number;
}

const COUNTIES = (shapeFile as unknown as { counties: { rings: [number, number][][] }[] }).counties;
const METRO: GeoJsonPolygonLike = {
  type: 'MultiPolygon',
  coordinates: COUNTIES.flatMap((c) => c.rings.map((ring) => [ring])),
};

/** The part drawn: where the neighborhoods are, not the counties' far corners. */
const VIEW = { west: -84.922, east: -83.685, north: 34.4, south: 33.33 };
const WIDTH = 825;
/** Units to a degree of longitude; a degree of latitude is longer by the cosine of where this is. */
const ACROSS = WIDTH / (VIEW.east - VIEW.west);
const DOWN = ACROSS / Math.cos((33.9 * Math.PI) / 180);
const HEIGHT = Math.round((VIEW.north - VIEW.south) * DOWN);
export const MAP_SIZE = { width: WIDTH, height: HEIGHT };

const x = (lng: number) => Math.round((lng - VIEW.west) * ACROSS);
const y = (lat: number) => Math.round((VIEW.north - lat) * DOWN);

/** The cities named on it, each moved by this much where its name would run off the edge. */
const NAMED: Record<string, readonly [number, number]> = {
  Atlanta: [0, 0],
  Alpharetta: [0, 0],
  Canton: [0, 0],
  Cartersville: [28, 0],
  Covington: [0, 0],
  Cumming: [0, 0],
  Douglasville: [0, 0],
  Gainesville: [-16, 0],
  Lawrenceville: [0, 0],
  Marietta: [0, 0],
  McDonough: [0, 0],
  Newnan: [18, -48],
};

/** A dot is a line of no length with a round end: one path for thousands of them. */
function dots(points: readonly Point[]): string {
  const at = points.filter(
    (p) =>
      p.lng > VIEW.west &&
      p.lng < VIEW.east &&
      p.lat > VIEW.south &&
      p.lat < VIEW.north &&
      pointInPolygon(p.lng, p.lat, METRO),
  );
  return [...new Set(at.map((p) => `M${x(p.lng)} ${y(p.lat)}h.1`))].join('');
}

/**
 * `cities` are Georgia's, for the names. The type is sized for the picture's
 * own width: a phone draws it at half the size a computer does, and a name
 * must be read on both.
 */
export function coverageMap(places: {
  tours: readonly Point[];
  cards: readonly Point[];
  cities: readonly (Point & { name: string })[];
}): string {
  const land = COUNTIES.flatMap((c) => c.rings)
    .map((ring) => `M${ring.map(([lng, lat]) => `${x(lng)} ${y(lat)}`).join('L')}Z`)
    .join('');
  const names = places.cities
    .flatMap((c) => {
      const by = NAMED[c.name];
      if (!by) return [];
      const big = c.name === 'Atlanta' ? ' class="big"' : '';
      return `<text${big} x="${x(c.lng) + by[0]}" y="${y(c.lat) + 10 + by[1]}">${c.name}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}"><style>.land{fill:#fff;stroke:#e9e9e4;stroke-width:2}.card,.tour{fill:none;stroke-linecap:round}.card{stroke:#2f7d5f;stroke-width:4.4;opacity:.7}.tour{stroke:#ee7f12;stroke-width:9}text{font:700 29px -apple-system,"Helvetica Neue",Arial,sans-serif;text-anchor:middle;fill:#111;paint-order:stroke;stroke:#fff;stroke-opacity:.92;stroke-width:8px;stroke-linejoin:round}.big{font-size:42px;font-weight:800}@media(min-width:500px){text{font-size:22px;stroke-width:6px}.big{font-size:33px}}</style><path class="land" d="${land}"/><path class="card" d="${dots(places.cards)}"/><path class="tour" d="${dots(places.tours)}"/>${names}</svg>`;
}
