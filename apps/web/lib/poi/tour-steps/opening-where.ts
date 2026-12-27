import { insideLimits } from '@/lib/cities/region';
/**
 * `where` step (phase1365): the first line of the film a run holds, written
 * again to say where its community sits. See `tour-orchestrator/opening-where.ts`.
 *
 *   pnpm tour <slug> --run <id> --steps where,generate,assemble --off-air
 *
 * Changes the run's first line, and how long the stills under it are held so
 * the longer line fits. Every other line is word for word what it was; no
 * photo is chosen, moved or set aside, and the music stays. Nothing is
 * searched for and nothing is bought: where the place sits is read off
 * coordinates we hold — its county, the limits of the cities round it
 * (`cities.boundary`), their centres. On the Mac.
 */
import { stamp } from '@/lib/content/stamps';
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { haversineMeters } from '@/lib/geo/distance';
import { roomForLines } from '../tour-orchestrator/line-room';
import { timeline } from '../tour-orchestrator/narration';
import {
  type PlacedByCode,
  openingWherePrompt,
  readOpeningWhere,
} from '../tour-orchestrator/opening-where';
import { countWords } from '../tour-orchestrator/vo-pass';
import { scripted, stampOf } from './plan';
import { type RunRow, type TourDb, saveStep } from './shared';

/** A city this far off says nothing of where a community sits. */
const NEAR_M = 20 * 1609.34;
/** Cities named to the writer: the nearest, and the address's own when that is another. */
const NEAR_MAX = 3;

const SIDES = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const;

/** Which way `to` lies from `from`, in eight. PURE. */
export function sideOf(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): (typeof SIDES)[number] {
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  const north = to.lat - from.lat;
  const degrees = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
  return SIDES[Math.floor((degrees + 22.5) / 45) % 8] as (typeof SIDES)[number];
}

type City = { name: string; lat: number; lng: number; boundary: unknown };

/**
 * The cities to name: the nearest by its centre, then the address's own, then
 * the next nearest — never more than `NEAR_MAX`, none past `NEAR_M`. PURE.
 */
export function citiesToName(
  centre: { lat: number; lng: number },
  addressCity: string | null,
  cities: readonly Pick<City, 'name' | 'lat' | 'lng'>[],
): Array<Pick<City, 'name' | 'lat' | 'lng'>> {
  const near = cities
    .map((c) => ({ c, m: haversineMeters(centre, c) }))
    .filter((x) => x.m <= NEAR_M)
    .sort((a, b) => a.m - b.m)
    .map((x) => x.c);
  const own = near.find((c) => c.name === addressCity);
  const picked = [near[0], own, ...near.slice(1)].filter(
    (c, i, all): c is Pick<City, 'name' | 'lat' | 'lng'> => !!c && all.indexOf(c) === i,
  );
  return picked.slice(0, NEAR_MAX);
}

/** Where a community lies by coordinates: its county, whose limits hold it, the cities near. */
export async function placedByCode(sb: TourDb, communityId: string): Promise<PlacedByCode | null> {
  const { data: c } = (await sb
    .from('communities')
    .select('city, county, state, lat, lng')
    .eq('id', communityId)
    .maybeSingle()) as {
    data: {
      city: string | null;
      county: string | null;
      state: string | null;
      lat: number | null;
      lng: number | null;
    } | null;
  };
  if (!c?.lat || !c.lng || !c.state) return null;
  const centre = { lat: c.lat, lng: c.lng };
  const { data: all } = (await sb
    .from('cities')
    .select('name, lat, lng')
    .eq('state', c.state)
    .not('lat', 'is', null)) as { data: Array<Pick<City, 'name' | 'lat' | 'lng'>> | null };
  const cities = all ?? [];
  const named = citiesToName(centre, c.city, cities);
  // Limits are read for the address's city and the few nearest only: a state's are megabytes.
  const close = cities
    .map((x) => ({ x, m: haversineMeters(centre, x) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, 6)
    .map((p) => p.x.name);
  const { data: limits } = (await sb
    .from('cities')
    .select('name, boundary')
    .eq('state', c.state)
    .in('name', [...new Set([...close, ...(c.city ? [c.city] : [])])])) as {
    data: Array<Pick<City, 'name' | 'boundary'>> | null;
  };
  const holds = (name: string) => {
    const row = (limits ?? []).find((l) => l.name === name);
    return row ? insideLimits(row.boundary, centre) : null;
  };
  return {
    county: c.county?.replace(/\s+County$/i, '') ?? null,
    addressCity: c.city,
    insideAddressCity: c.city ? holds(c.city) : null,
    insideOther: close.find((name) => name !== c.city && holds(name) === true) ?? null,
    near: named.map((n) => ({
      name: n.name,
      side: sideOf(centre, n),
      // As the crow flies: the free router turned away every second call of twenty.
      miles: Math.max(1, Math.round(haversineMeters(centre, n) / 1609.34)),
    })),
  };
}

interface FilmShot {
  duration_s: number;
  engine?: string | null;
  clip_s?: number;
}
interface Segment {
  index?: number;
  startClip?: number;
  endClip?: number;
  startS?: number;
  endS?: number;
  text?: string;
  words?: number;
}

/** Each line's times as its shots now run. PURE. */
function retimed<L extends Segment>(rows: readonly L[], shots: readonly FilmShot[]): L[] {
  const { starts, end } = timeline(shots, TOUR_XFADE_S);
  return rows.map((row) =>
    typeof row.startClip === 'number'
      ? {
          ...row,
          startS: starts[row.startClip] ?? row.startS,
          endS: starts[(row.endClip ?? row.startClip) + 1] ?? end,
        }
      : row,
  );
}

/**
 * The film with its first line said anew: the stills under that line held as
 * long as its words need, and every line's times moved by as much. PURE.
 */
export function withOpening<S extends FilmShot, L extends Segment>(
  shots: readonly S[],
  lines: readonly L[],
  text: string,
): { shots: S[]; lines: L[] } {
  const first = lines[0];
  if (!first) return { shots: [...shots], lines: [...lines] };
  const held = roomForLines(shots, [
    { text, startClip: first.startClip ?? 0, endClip: first.endClip ?? first.startClip ?? 0 },
  ]);
  return {
    shots: held,
    lines: retimed(lines, held).map((line, i) =>
      i === 0 ? { ...line, text, words: countWords(text) } : line,
    ),
  };
}

export async function runOpeningWhere(sb: TourDb, run: RunRow) {
  const step = run.step_results.photos as unknown as
    | {
        shots?: FilmShot[];
        narration?: { segments?: Segment[]; sections?: Segment[] };
      }
    | undefined;
  const film = step?.shots ?? [];
  const lines = step?.narration?.segments ?? [];
  const before = lines[0]?.text?.trim();
  if (run.scope.kind !== 'community' || film.length === 0 || !before) {
    return { error: 'no_film', message: 'this run holds no community film with a first line' };
  }
  const [{ data: community }, placed] = await Promise.all([
    sb.from('communities').select('name').eq('id', run.entity_id).single(),
    placedByCode(sb, run.entity_id),
  ]);
  if (!community) throw new Error('no such community');
  if (!placed?.county) {
    return { error: 'not_placed', message: 'no county or no coordinates: nothing to say' };
  }
  const ask = { name: community.name as string, line: before, placed };
  const best = await scripted(
    `where ${run.entity_id}`,
    ask.name,
    (last) => openingWherePrompt(ask, last),
    (text) => readOpeningWhere(text, ask),
  );
  if (!best) return { error: 'narration_failed', message: 'no line came back' };
  // A line still at fault after its tries is not said: the film stays as it is.
  if (best.problems.length) {
    return { error: 'line_refused', message: best.problems.join('; '), tried: best.text, placed };
  }
  await stamp(sb, stampOf(run), ['lines.where']);

  const next = withOpening(film, lines, best.text);
  const sections = step?.narration?.sections;
  await saveStep(sb, run, 'photos', {
    ...step,
    shots: next.shots,
    narration: {
      ...step?.narration,
      segments: next.lines,
      ...(sections ? { sections: retimed(sections, next.shots) } : {}),
    },
  });
  const seconds = (shots: readonly FilmShot[]) =>
    Number(timeline(shots, TOUR_XFADE_S).end.toFixed(1));
  return {
    ok: true,
    before,
    after: best.text,
    placed,
    words: countWords(best.text) - countWords(before),
    seconds: seconds(next.shots),
    was: seconds(film),
  };
}
