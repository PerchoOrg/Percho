/**
 * What kind of place a picture of a film shows, and a film's pictures put
 * together by kind (phase1373). PURE.
 *
 * Owner 2026-12-27, of fifty films told the new way: 「结构让我觉得有一点松散 …
 * 学校应该放在一起来说 吃饭、娱乐也应该放在一起来说 不要太零散」, and of the
 * order the kinds come in: 「按类别成组 但是叙事顺序不用固定」. A told film goes
 * through what is around a community nearest first (`neighborStops`), so a
 * school a mile off and one three miles off stand four places apart.
 *
 * Seven kinds. The page's own table (`aroundKind`) decides wherever it has an
 * answer; a film shows places a page leaves off (a hospital, a station), so
 * every picture has a kind here and none is left over.
 */

import { aroundKind } from '@/lib/communities/around';

export const FILM_KINDS = ['own', 'schools', 'outdoors', 'eat', 'do', 'shop', 'around'] as const;
export type FilmKind = (typeof FILM_KINDS)[number];

/** As a writer is told of them. */
export const KIND_NAMES: Record<FilmKind, string> = {
  own: 'the community itself',
  schools: 'schools',
  outdoors: 'parks and the outdoors',
  eat: 'food and drink',
  do: 'things to do',
  shop: 'shops and everyday errands',
  around: 'getting around and the practical',
};

/** Places a page leaves off and a film may show: how one gets about, and what one needs. */
const AROUND =
  /station|airport|transit|bus_stop|park_and_ride|hospital|medical|doctor|dentist|health|veterinary|university|college|post_office|government|city_hall|courthouse|fire_station|police|place_of_worship|church/;
const EAT =
  /steak_house|bar_and_grill|_bar$|donut|bagel|pizza|diner|bistro|dessert|candy|food|meal|cater/;
const INDOORS =
  /sports_complex|sports_club|sports_activity_location|community_center|gym|fitness|yoga|bowling|skating|amusement|movie|theater|museum|library/;
const OUTSIDE = new Set(['outdoor', 'waterfront', 'pets']);
const SHOP = /market|butcher|farm|florist|shopping|store|outlet|_shop$/;

const BY_BUCKET: Record<string, FilmKind> = {
  schools: 'schools',
  dining: 'eat',
  nightlife: 'eat',
  shopping: 'shop',
  daily_errands: 'shop',
  asian_community: 'shop',
  outdoor: 'outdoors',
  waterfront: 'outdoors',
  pets: 'outdoors',
  fitness: 'do',
  kids: 'do',
  civic: 'do',
  faith: 'around',
  work_hubs: 'around',
  healthcare: 'around',
  transit: 'around',
};

export function filmKind(of: {
  bucket: string | null | undefined;
  primaryType: string | null | undefined;
  types: readonly string[] | null | undefined;
  name: string;
}): FilmKind {
  if (of.bucket === 'amenities') return 'own';
  const bucket = of.bucket ?? '';
  const type = of.primaryType ?? '';
  // A bar and grill is somewhere to eat, whatever else Google lists of it.
  if (EAT.test(type)) return 'eat';
  const paged = aroundKind(of.primaryType ?? null, of.types ?? [], bucket, of.name);
  if (paged === 'errands') return 'shop';
  // Research filed it under the outdoors and the page under things to do: bike trails, a golf course.
  if (paged === 'do' && OUTSIDE.has(bucket)) return 'outdoors';
  // A skating rink or a recreation centre that Google also lists as a park is somewhere to go.
  if (paged === 'outdoors' && INDOORS.test(type) && !OUTSIDE.has(bucket)) return 'do';
  if (paged && (FILM_KINDS as readonly string[]).includes(paged)) return paged as FilmKind;
  // A studio Google files under "health" is somewhere to go, before it is a clinic.
  if (bucket === 'fitness') return 'do';
  if (/farmers?.? market|\bmarket\b/i.test(of.name) && !AROUND.test(type)) return 'shop';
  if (AROUND.test(type)) return 'around';
  if (SHOP.test(type)) return 'shop';
  return BY_BUCKET[bucket] ?? 'do';
}

/** What one needs, not where one goes: a film does not end on these. */
const PRACTICAL: ReadonlySet<FilmKind> = new Set(['schools', 'shop', 'around']);

/** elementary → middle → high, the order a child goes through them; any other school after. */
const SCHOOL_LEVEL = [
  /\belementary\b|\bprimary\b/i,
  /\bmiddle\b|\bjunior\b|\bintermediate\b/i,
  /\bhigh\b/i,
];
const levelOf = (name: string): number => {
  const at = SCHOOL_LEVEL.findIndex((re) => re.test(name));
  return at < 0 ? SCHOOL_LEVEL.length : at;
};

/** A picture as its film knows it: which kind, and which place. */
export interface Placed {
  kind: FilmKind;
  /** The place's id, or its name where it has none. */
  place: string;
  name: string;
}

/**
 * A film's own pictures, put together by kind. Nothing is added and nothing
 * left out. The film's first picture stays its first (owner: 「你之前版本的
 * 开场就不错」), and a film that comes home at its end still does: the
 * community's own pictures that close it stay where they stand.
 *
 * Before them the kinds come in the order the film first shows each, so a
 * film is changed no more than its kinds were apart. The community's own
 * pictures keep the order they have: that order is the film's own telling of
 * the place. Inside any other kind a place's pictures stay together in their
 * order, places as the film first shows them — but the schools, which go as
 * a child goes through them.
 *
 * And a film that does not come home at its end does not end on errands: the
 * schools, the shops and the practical give way to the last kind that is
 * somewhere to go, so the last picture is a park, a table or a stage.
 */
export function regroup<T>(shots: readonly T[], of: (shot: T) => Placed): T[] {
  const placed = shots.map((shot) => ({ shot, ...of(shot) }));
  let foot = placed.length;
  while (foot > 0 && placed[foot - 1]?.kind === 'own') foot--;
  const body = placed.slice(0, foot);
  const first = body[0];

  const kinds = [...new Set(body.map((p) => p.kind))];
  if (foot === placed.length) {
    let tail = kinds.length;
    while (tail > 0 && PRACTICAL.has(kinds[tail - 1] as FilmKind)) tail--;
    // Not the kind the film opens on: that one stays where it is.
    if (tail < kinds.length && tail > 1) kinds.push(...kinds.splice(tail - 1, 1));
  }
  const grouped = kinds.flatMap((kind) => {
    const of = body.filter((p) => p.kind === kind);
    if (kind === 'own') return of;
    const places = [...new Set(of.map((p) => p.place))];
    if (kind === 'schools') {
      const level = (place: string) =>
        place === first?.place ? -1 : levelOf(of.find((p) => p.place === place)?.name ?? '');
      // A stable sort: two schools of one level stay as the film had them.
      places.sort((a, b) => level(a) - level(b));
    }
    return places.flatMap((place) => of.filter((p) => p.place === place));
  });
  return [...grouped, ...placed.slice(foot)].map((p) => p.shot);
}

/** The parts a film falls into: each run of one kind, by its first and last picture from 0. */
export function partsOf<K extends string = FilmKind>(
  kinds: readonly (K | undefined)[],
): Array<{ kind: K; start: number; end: number }> {
  const out: Array<{ kind: K; start: number; end: number }> = [];
  kinds.forEach((kind, i) => {
    if (!kind) return;
    const last = out.at(-1);
    if (last && last.kind === kind && last.end === i - 1) last.end = i;
    else out.push({ kind, start: i, end: i });
  });
  return out;
}

/**
 * Whether a film is in parts: every kind in one run, the community itself at
 * the head and again at the foot if it likes. A film that is not goes from
 * one kind to another and back, and nothing can be asked of its parts.
 */
export function inParts(kinds: readonly (string | undefined)[]): boolean {
  if (kinds.length === 0 || kinds.some((k) => !k)) return false;
  const parts = partsOf(kinds);
  const seen = new Set<string>();
  return parts.every((part, i) => {
    const again = seen.has(part.kind);
    seen.add(part.kind);
    return !again || (part.kind === 'own' && i === parts.length - 1);
  });
}
