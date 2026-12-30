/**
 * The communities homes are sold in that Percho has no row for (phase1547).
 * Owner, 2026-12-30: 「覆盖率是最最重要的 … 保证有成交的地方都有这个卡片」. PURE —
 * the feed's sales and the rows there are in, the rows to make out;
 * `scripts/admin/basic-card-rows.ts` does the I/O.
 *
 * A sale is a row's by the rules the weekly count uses (`rowsByCommunity`).
 * What no row holds is gathered by the feed's name and its county, and given
 * a row when it has `ENOUGH` sales, is a place's name, and is not a row, a
 * section or a pod of one already there (`lib/communities/naming.ts`).
 */
import { communityNameIssue } from '@/lib/communities/explore-audit';
import { cleanName, isPodOf, squash, titleCaseName, unwrap } from '@/lib/communities/naming';
import { countyName, normalizeSubdivision } from '@/lib/fmls-stats/build';
import { type FactsRow, rowsByCommunity } from '@/lib/fmls-stats/facts';
import {
  OWN_NAME_KM,
  type QueueRow,
  SAME_COMMUNITY_KM,
  kmBetween,
  ownRowFarther,
  pickRow,
  settleRow,
  tidyName,
} from '@/lib/fmls-stats/target-queue';

/** One sale under a name is as often a misspelling as a place. */
export const ENOUGH = 2;
/** The same name over a county line is one place when it stands this near. */
const ONE_PLACE_KM = 6;
/** Sales whose middle one is further than this from their centre are several places of one name. */
const SPREAD_KM = 3;

export interface HeldRow extends QueueRow {
  county: string | null;
}
export type SaleRow = FactsRow & { City: string | null };

export interface NewRow {
  /** The feed's name for it, normalised: what finds its sales again. */
  key: string;
  name: string;
  city: string;
  county: string;
  lat: number;
  lng: number;
  sales: number;
}

/** Names that are no place: a land office's words, a street address, a building's number. */
const NO_PLACE =
  /^(home ?sites?|lots?|land|acreage|metes|rural|county|city of|districts?|dist|na|tbd|unknown|not|no|see|other|private|residential|subdivision|misc|r\d|zoned)\b|^\d+ (?!oaks|pines|sisters|lakes)|\b(land area|private dock|property|prop|tract|heirs)\b|^(the|city|lake|grove|village|park)$|\b(ph|u|sub|m|t|sr|l)\d+\b|^rl\b/;
/** One owner's plat, "B H Propes" or "George H Miller": a lone letter, and no word for homes. */
const A_PERSON = /(^|\s)[a-z](\s|$)/;
const HOMES = /\b(lofts|residences|condos|estates|park|place|village|woods|mar)$/;

const abbreviated: Record<string, string> = {
  rdg: 'ridge',
  spgs: 'springs',
  sprgs: 'springs',
  spg: 'spring',
  ests: 'estates',
  est: 'estates',
  vlg: 'village',
  crk: 'creek',
  hts: 'heights',
  hgts: 'heights',
  mtn: 'mountain',
  xing: 'crossing',
  lndg: 'landing',
  plntn: 'plantation',
  trce: 'trace',
  pk: 'park',
  frst: 'forest',
  hls: 'hills',
  mnr: 'manor',
  sta: 'station',
};
/** "Laurel Spgs" written out; the name itself where nothing in it is shortened. */
export const inFull = (key: string): string =>
  key
    .split(' ')
    .map((w) => abbreviated[w] ?? w)
    .join(' ');

function middle(values: (number | null)[]): number | null {
  const s = values.filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
  return s[s.length >> 1] ?? null;
}

function byCount(values: (string | null)[]): string[] {
  const n = new Map<string, number>();
  for (const v of values) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

const flat = (raw: string) =>
  raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * What the place is called: the feed's most used spelling that is the name
 * and nothing more ("Townhomes" may stay, a phase or a unit may not), else
 * the normalised name with its capitals.
 */
export function nameFor(key: string, spellings: readonly string[]): string {
  const forms = new Set(
    ['', 'the '].flatMap((a) => ['', ' townhomes', ' townhouses'].map((b) => `${a}${key}${b}`)),
  );
  const good = spellings.find(
    (s) => forms.has(flat(s)) && normalizeSubdivision(s) === key && !communityNameIssue(s),
  );
  if (!good) return titleCaseName(key);
  const shouted = good === good.toUpperCase() || good === good.toLowerCase();
  if (shouted) return titleCaseName(good);
  // "Saddle creek", "DELMAR park": a word as it is written in a name.
  return tidyName(good.replace(/\s*@\s*/g, ' @ ').replace(/\s+/g, ' '))
    .split(' ')
    .map((w) =>
      /^(at|of|on|in|the|and|by)$/.test(w)
        ? w
        : /^[A-Z]{5,}$/.test(w)
          ? titleCaseName(w)
          : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(' ');
}

export function missingRows(input: {
  sales: readonly SaleRow[];
  rows: readonly HeldRow[];
  aliases?: ReadonlyMap<string, readonly string[]>;
}): {
  make: NewRow[];
  /** Rows that are a place whose sales the count does not find: they stand too far from them. */
  there: { id: string; slug: string; sales: number }[];
  left: Record<string, { places: number; sales: number; names: string[] }>;
} {
  const { sales, rows, aliases } = input;
  const held = new Set<string>();
  for (const list of rowsByCommunity({ communities: rows, rows: sales, aliases }).values())
    for (const s of list) held.add(s.ListingKey);

  type Group = { key: string; sales: SaleRow[]; lat: number; lng: number };
  const left: ReturnType<typeof missingRows>['left'] = {};
  const leave = (why: string, key: string, n: number) => {
    const l = left[why] ?? { places: 0, sales: 0, names: [] };
    left[why] = l;
    l.places += 1;
    l.sales += n;
    if (l.names.length < 15) l.names.push(`${key} (${n})`);
  };

  const byName = new Map<string, SaleRow[]>();
  for (const s of sales) {
    if (held.has(s.ListingKey)) continue;
    const key = normalizeSubdivision(s.SubdivisionName);
    if (!key) continue;
    const at = `${squash(inFull(key))}|${countyName(s.CountyOrParish)}`;
    const list = byName.get(at);
    if (list) list.push(s);
    else byName.set(at, [s]);
  }
  const groups: Group[] = [];
  const named = new Map<string, Group[]>();
  for (const [at, list] of [...byName].sort((a, b) => b[1].length - a[1].length)) {
    const key = byCount(list.map((s) => normalizeSubdivision(s.SubdivisionName)))[0] ?? '';
    const lat = middle(list.map((s) => s.Latitude));
    const lng = middle(list.map((s) => s.Longitude));
    if (lat === null || lng === null) {
      leave('no position', key, list.length);
      continue;
    }
    const name = at.split('|')[0] ?? '';
    const over = (named.get(name) ?? []).find(
      (g) => kmBetween(g.lat, g.lng, lat, lng) < ONE_PLACE_KM,
    );
    if (over) {
      over.sales.push(...list);
      continue;
    }
    const g = { key, sales: list, lat, lng };
    groups.push(g);
    named.set(name, [...(named.get(name) ?? []), g]);
  }

  const cities = new Set(sales.map((s) => (s.City ?? '').toLowerCase()).filter(Boolean));
  const near = grid(rows);
  const there: ReturnType<typeof missingRows>['there'] = [];
  const good: Group[] = [];
  for (const g of groups) {
    const n = g.sales.length;
    if (n < ENOUGH) {
      leave('one sale', g.key, n);
      continue;
    }
    if (!cleanName(g.key) || NO_PLACE.test(g.key) || !/[a-z]{3}/.test(g.key)) {
      leave('not a place’s name', g.key, n);
      continue;
    }
    if (A_PERSON.test(g.key) && !HOMES.test(g.key)) {
      leave('a person’s name', g.key, n);
      continue;
    }
    // A name with a shortened word is on no sign, and two in one ("Arbor/Dunwoody Springs") are no place's.
    const spelled = byCount(g.sales.map((s) => s.SubdivisionName))[0] ?? '';
    if (inFull(g.key) !== g.key || spelled.includes('/')) {
      leave('a shortened or a double name', g.key, n);
      continue;
    }
    if (cities.has(g.key)) {
      leave('a city’s name', g.key, n);
      continue;
    }
    const off = middle(
      g.sales.map((s) =>
        s.Latitude === null || s.Longitude === null
          ? null
          : kmBetween(g.lat, g.lng, s.Latitude, s.Longitude),
      ),
    );
    if ((off ?? 0) > SPREAD_KM) {
      leave('several places of one name', g.key, n);
      continue;
    }
    const target = {
      fmlsKey: g.key,
      city: byCount(g.sales.map((s) => s.City))[0] ?? '',
      lat: g.lat,
      lng: g.lng,
    };
    const around = near(g.lat, g.lng);
    const full = squash(inFull(g.key));
    const row =
      settleRow(target, pickRow(target, around, new Set()), new Set(), communityNameIssue) ??
      ownRowFarther(target, around, communityNameIssue) ??
      around.find(
        (r) =>
          squash(inFull(normalizeSubdivision(r.name))) === full &&
          kmBetween(g.lat, g.lng, r.lat ?? 0, r.lng ?? 0) < ONE_PLACE_KM,
      );
    if (row) {
      there.push({ id: row.id, slug: row.slug, sales: n });
      leave('a row there already', g.key, n);
      continue;
    }
    const inner = unwrap(g.key);
    if (
      inner &&
      around.some(
        (r) =>
          isPodOf(inner, r.name) &&
          kmBetween(g.lat, g.lng, r.lat ?? 0, r.lng ?? 0) < SAME_COMMUNITY_KM,
      )
    ) {
      leave('a pod of a row there', g.key, n);
      continue;
    }
    good.push(g);
  }

  // A section or a pod of another that is given a row: the longer name goes under the shorter.
  const sectionOf = (g: Group) =>
    good.find(
      (h) =>
        h !== g &&
        h.key.length >= 6 &&
        (g.key.startsWith(`${h.key} `) || isPodOf(unwrap(g.key) ?? '', h.key)) &&
        kmBetween(g.lat, g.lng, h.lat, h.lng) < SAME_COMMUNITY_KM,
    );
  // The feed writes "Mcdonough"; a city is spelled as most rows spell it.
  const spelling = new Map(
    byCount(rows.map((r) => r.city ?? null))
      .reverse()
      .map((c) => [c.toLowerCase(), c]),
  );
  const make: NewRow[] = [];
  for (const g of good) {
    if (sectionOf(g)) {
      leave('a section of another new row', g.key, g.sales.length);
      continue;
    }
    const city = byCount(g.sales.map((s) => s.City))[0] ?? '';
    make.push({
      key: g.key,
      name: nameFor(g.key, byCount(g.sales.map((s) => s.SubdivisionName?.trim() ?? null))),
      city: spelling.get(city.toLowerCase()) ?? city,
      county: byCount(g.sales.map((s) => countyName(s.CountyOrParish)))[0] ?? '',
      lat: g.lat,
      lng: g.lng,
      sales: g.sales.length,
    });
  }
  return { make: make.sort((a, b) => b.sales - a.sales), there, left };
}

/** The rows round a point, out of a grid of a tenth of a degree (about 10 km): every one within `OWN_NAME_KM`. */
function grid(rows: readonly HeldRow[]): (lat: number, lng: number) => HeldRow[] {
  const size = 0.1;
  const cells = new Map<string, HeldRow[]>();
  const cell = (lat: number, lng: number, a = 0, b = 0) =>
    `${Math.floor(lat / size) + a},${Math.floor(lng / size) + b}`;
  for (const r of rows) {
    if (r.lat === null || r.lng === null) continue;
    const at = cell(r.lat, r.lng);
    cells.set(at, [...(cells.get(at) ?? []), r]);
  }
  const round = [-1, 0, 1];
  return (lat, lng) =>
    round
      .flatMap((a) => round.flatMap((b) => cells.get(cell(lat, lng, a, b)) ?? []))
      .filter((r) => kmBetween(lat, lng, r.lat ?? 0, r.lng ?? 0) <= OWN_NAME_KM);
}
