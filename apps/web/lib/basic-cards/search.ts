/**
 * The places with a basic card that typed words name (phase1554), for Search:
 * owner 2026-12-30, 「搜索里应该变成搜得到的逻辑」 — found as a place with a film
 * is, by the same rule (`namesPlace`), but asked of the database: there are
 * thousands of them, too many to hold in memory as the filmed ones are.
 *
 * `q` is `mobileSearchQuerySchema`'s output — `[a-z0-9 -]`, so it is safe in a
 * filter.
 */
import { nameLike } from '@/lib/listings/place-match';
import type { TypedClient } from '@/lib/supabase/server';
import { fuzzyMatches } from '@percho/shared/fuzzy-name';
import { type Placed, oneACommunity } from './found';
import { type BasicLevel, readStills } from './stills';

export interface BasicFound {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  /** The first of its photographs. */
  photo: string;
}
export type BasicMatches = Record<BasicLevel, BasicFound[]>;

const COLUMNS = 'level, place_id, slug, name, city, state, county, lat, lng';
type Row = {
  level: string | null;
  place_id: string | null;
  slug: string | null;
  name: string | null;
  city: string | null;
  state: string | null;
  county: string | null;
  lat: number | null;
  lng: number | null;
};

/** Most of one level a search brings back; the most homes sold come first. */
const LIMIT = { community: 40, city: 10, area: 5 } as const satisfies Record<BasicLevel, number>;
/** Rows read for them: one community may be several. */
const ROWS = 80;
/** Shorter than this, letters run together across words match by accident (`place-match.ts`). */
const JOINED_MIN = 5;

/** What the words find: by a place's own name first, then the communities of a city so named. */
async function namedRows(sb: TypedClient, q: string): Promise<Row[]> {
  const read = () =>
    sb
      .from('basic_card_places')
      .select(COLUMNS)
      .order('size', { ascending: false, nullsFirst: false })
      .limit(ROWS);
  if (/^\d{5}$/.test(q)) {
    const { data, error } = await read().eq('zip', q);
    if (error) throw new Error(`basic search: ${error.message}`);
    return data;
  }
  const like = nameLike(q);
  const joined = q.replace(/[^a-z0-9]/g, '');
  const [byName, byCity] = await Promise.all([
    read().or(`name.ilike.${like},also.ilike.${like}`),
    read().or(
      joined.length < JOINED_MIN
        ? `city.ilike.%${q}%`
        : `city.ilike.%${q}%,letters.like.%${joined}%`,
    ),
  ]);
  const error = byName.error ?? byCity.error;
  if (error) throw new Error(`basic search: ${error.message}`);
  return [...(byName.data ?? []), ...(byCity.data ?? [])];
}

/** The rows of one level, each place once, with its photograph; one that has none left is not found. */
async function found(
  sb: TypedClient,
  level: BasicLevel,
  rows: readonly Row[],
  filmed: readonly Placed[],
): Promise<BasicFound[]> {
  const byId = new Map(
    rows.flatMap((r) =>
      r.level === level && r.place_id && r.slug && r.name && r.state
        ? [[r.place_id, { ...r, id: r.place_id, slug: r.slug, name: r.name, state: r.state }]]
        : [],
    ),
  );
  const all = [...byId.values()];
  const each = (level === 'community' ? oneACommunity(all, filmed) : all).slice(0, LIMIT[level]);
  const stills = await readStills(
    sb,
    level,
    each.map((r) => r.id),
  );
  return each.flatMap((r) => {
    const photo = stills.get(r.id)?.[0]?.thumbUrl;
    if (!photo) return [];
    const { id, slug, name, city, state, county, lat, lng } = r;
    return [{ id, slug, name, city, state, county, lat, lng, photo }];
  });
}

const NONE: BasicMatches = { community: [], city: [], area: [] };

/** Extra, as what the words named is: a failed read leaves the search with its films. */
async function orNone(sb: TypedClient, rows: Promise<Row[]>, filmed: readonly Placed[]) {
  try {
    const named = await rows;
    if (named.length === 0) return NONE;
    const [community, city, area] = await Promise.all([
      found(sb, 'community', named, filmed),
      found(sb, 'city', named, filmed),
      found(sb, 'area', named, filmed),
    ]);
    return { community, city, area };
  } catch (err) {
    console.warn('[basic search] unavailable', err instanceof Error ? err.message : err);
    return NONE;
  }
}

/** Every place with a basic card that the words name; a community with a film is left to its film. */
export async function searchBasic(
  sb: TypedClient,
  q: string,
  filmed: Promise<readonly Placed[]>,
): Promise<BasicMatches> {
  const rows = namedRows(sb, q);
  // Handled below, with the films in hand: they are read beside it.
  rows.catch(() => {});
  return orNone(sb, rows, await filmed);
}

/** The cities and metro areas whose name is close to misspelt words, as `fuzzyMatches` reads one. */
export async function closeBasic(sb: TypedClient, q: string): Promise<BasicMatches> {
  const rows = sb
    .from('basic_card_places')
    .select(COLUMNS)
    .in('level', ['city', 'area'])
    .then(({ data, error }) => {
      if (error) throw new Error(`basic search: ${error.message}`);
      return fuzzyMatches(q, data, (r) => r.name ?? '');
    });
  return orNone(sb, Promise.resolve(rows), []);
}

/** The pages of these communities that have a basic card, by id: Search opens them rather than asks for them. */
export async function basicSlugs(
  sb: TypedClient,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await sb
    .from('basic_card_places')
    .select('place_id, slug')
    .in('place_id', [...ids]);
  if (error) throw new Error(`basic slugs: ${error.message}`);
  return new Map(data.flatMap((r) => (r.place_id && r.slug ? [[r.place_id, r.slug]] : [])));
}
