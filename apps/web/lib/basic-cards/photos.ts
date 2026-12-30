/**
 * Which photographs a basic card shows — the card of a place with no film
 * (phase1542). PURE; the reads, the asks and the writes are
 * `scripts/admin/basic-card-photos.ts`.
 *
 * Owner 2026-12-30: the photograph is only the way in, so it is found cheaply,
 * the likeliest listing first; what is the community's own and unusual before
 * what is common (「先找独特的，然后再找常见的」: the gate, many homes seen from
 * above, the clubhouse; a pool is allowed, but pools all look alike); a
 * landmark outside the community where it has nothing; and every place with
 * sales has some (「覆盖率是最最重要的」).
 *
 * A listing's photographs are read thirty at a time, as one numbered sheet:
 * $0.0004 a sheet, where a read apiece was forty times that. 88% of them carry
 * no label from the feed, so the label only says which listing to open first.
 */

/** The wording of the two asks below, kept on each row. The next number when a card would come out otherwise. */
export const ASKED = 2;

/** In the order they are stored; which one the card shows is `coverFirst`. */
export const KINDS = [
  'entrance',
  'overview',
  'clubhouse',
  'golf',
  'water',
  'courts',
  'playground',
  'green',
  'street',
  'pool',
] as const;
export type Kind = (typeof KINDS)[number];
const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind);
/** What few communities have, or what shows this one and no other. */
const UNUSUAL: readonly Kind[] = ['entrance', 'overview', 'clubhouse', 'water', 'golf'];

export const MAX_SHEETS = 5;
export const ON_A_SHEET = 30;
/** A card has at least this many: landmarks near by make up the rest. */
export const AT_LEAST = 3;
export const AT_MOST = 5;

export interface Shot {
  url: string;
  order: number;
  label: string | null;
}
export interface Gallery {
  id: string;
  date: string | null;
  office: string | null;
  address: string;
  features: string;
  shots: Shot[];
}
export interface Found {
  kind: Kind;
  score: number;
  sign: string | null;
  listing: string;
  office: string | null;
  shot: Shot;
}
export interface Checked extends Found {
  bad: boolean;
  pin: boolean;
  sameAs: number | null;
  appeal: number;
}

const INSIDE =
  /kitchen|bath|bed|living|dining|floor plan|laundry|closet|office|basement|family|garage|bonus|sun room|sitting|mud|game|breakfast|storage|pantry|bar|exercise|great|media|loft|den|attic|study|hall|fireplace|hobby|stairs|wine|foyer|entry|deck|patio|balcony|structure|yard|out build/i;
const OF_THE_COMMUNITY = /community|aerial|pool|club|view/i;

/**
 * The galleries in the order to open them: those with the most photographs
 * labelled for the community, then the fullest, then the newest. A home listed
 * twice is opened once, and its labelled rooms are left out.
 */
export function likeliestFirst(galleries: readonly Gallery[]): Gallery[] {
  const seen = new Set<string>();
  const labelled = (g: Gallery) =>
    Math.min(g.shots.filter((s) => OF_THE_COMMUNITY.test(s.label ?? '')).length, 4);
  return galleries
    .map((g) => ({
      ...g,
      shots: g.shots
        .filter((s) => !(s.label && INSIDE.test(s.label)))
        .sort((a, b) => a.order - b.order),
    }))
    .filter((g) => {
      const at = g.address.toLowerCase();
      if (g.shots.length === 0 || (at && seen.has(at))) return false;
      seen.add(at);
      return true;
    })
    .sort(
      (a, b) =>
        labelled(b) - labelled(a) ||
        Math.min(b.shots.length, 40) - Math.min(a.shots.length, 40) ||
        (b.date ?? '').localeCompare(a.date ?? ''),
    );
}

/** One sheet of a gallery: all of it, or its front and its end, where these photographs stand. */
export const forSheet = (shots: readonly Shot[]): Shot[] =>
  shots.length <= ON_A_SHEET
    ? [...shots]
    : [...shots.slice(0, 4), ...shots.slice(-(ON_A_SHEET - 4))];

/** Three kinds, one of them unusual: no more galleries are opened. */
export function enough(found: readonly Found[]): boolean {
  const good = new Set(found.filter((f) => f.score >= 0.7).map((f) => f.kind));
  return good.size >= AT_LEAST && UNUSUAL.some((k) => good.has(k));
}

export function sheetPrompt(name: string, city: string | null, n: number): string {
  return `This is a contact sheet of ${n} numbered photographs from the listing of ONE home for sale in the community "${name}"${city ? `, ${city}, Georgia` : ''}. Most show that home. Find the few that show the COMMUNITY around it.

Kinds:
- entrance: the way into the community: a gate, or a wall or monument with a community's name on it.
- overview: taken from high above, with MANY homes in it (about eight roofs or more), so one sees the neighborhood as a whole. Not a home and its two or three neighbors; not treetops with a roof or two.
- clubhouse: the community's clubhouse or amenity building, outside or inside.
- water: a lake, pond or river that is a clear part of the picture.
- golf: a golf course.
- courts: tennis, pickleball or basketball courts.
- playground
- pool: a pool SHARED by the community: large, with rows of loungers, a fence round it, a pool house. A pool in a home's own back yard is NOT one.
- green: a park, green, trail or square of the community.
- street: a street or a row of several homes seen from the ground, not one home.

Leave out: the home itself, its rooms, its yard, its own aerials; maps, plans, drawings, logos, pictures with words or graphics laid over them; shops, schools and city sights.
For each one found give its number, its kind, how good a picture it is from 0 to 1 (sharp, bright, well framed, the subject plain to see), and, when a name can be read on a sign in it, that name.
Return JSON only: {"found":[{"n":7,"kind":"entrance","score":0.8,"sign":"The Oaks"}]}. An empty list is a good answer.`;
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(record) : []);

/** The sheet's answer: a number not on it, or a kind not asked for, is dropped. */
export function readSheet(answer: unknown, shots: readonly Shot[], gallery: Gallery): Found[] {
  return list(record(answer).found).flatMap((f) => {
    const shot = shots[Number(f.n) - 1];
    if (!shot || !isKind(f.kind)) return [];
    return [
      {
        kind: f.kind,
        score: Number(f.score) || 0,
        sign: typeof f.sign === 'string' && f.sign.trim() ? f.sign.trim() : null,
        listing: gallery.id,
        office: gallery.office,
        shot,
      },
    ];
  });
}

/** What the community must be listed as having before a photograph of one is believed to be its own. */
const NAMED: Partial<Record<Kind, RegExp>> = {
  pool: /pool/i,
  courts: /tennis|pickle|court/i,
  clubhouse: /club/i,
  golf: /golf/i,
};
/** One listing in ten: a single agent's wrong tick does not make a pool. */
const SHARE_NAMING = 0.1;

const plainWords = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[a-z]+/g) ?? []).filter(
      (w) => w.length > 3 && !['park', 'estates', 'homes', 'phase'].includes(w),
    ),
  );

/**
 * The few that go to the check, best of each kind first and a second of each
 * after. A pool, courts, a clubhouse or a golf course no listing names is a
 * home's own or a park's. A gate with another place's name on it is not this
 * community's gate; it still shows what is round it.
 */
export function shortlist(
  name: string,
  found: readonly Found[],
  galleries: readonly Gallery[],
): Found[] {
  const named = (k: Kind) => {
    const re = NAMED[k];
    if (!re) return true;
    const n = galleries.filter((g) => re.test(g.features)).length;
    return n > SHARE_NAMING * galleries.length;
  };
  const own = plainWords(name);
  const usable = found
    .filter((f) => named(f.kind))
    .map((f): Found => {
      const sign = plainWords(f.sign ?? '');
      const others = sign.size > 0 && own.size > 0 && ![...sign].some((w) => own.has(w));
      return f.kind === 'entrance' && others ? { ...f, kind: 'green' } : f;
    });
  const picked: Found[] = [];
  const seen = new Set<string>();
  for (const _round of [1, 2])
    for (const kind of KINDS) {
      const best = usable
        .filter((f) => f.kind === kind && !seen.has(f.shot.url))
        .sort((a, b) => b.score - a.score)[0];
      if (!best || picked.length >= 8) continue;
      picked.push(best);
      seen.add(best.shot.url);
    }
  return picked;
}

export function checkPrompt(what: string, n: number): string {
  return `${n} numbered photographs chosen for the card of ${what}. For EACH number answer:
- "bad": true if it is a map, a plan, a drawing or a rendering; or carries an inset picture, words or a logo laid over it; or its subject is a notice board, a rules sign or an information panel (a gate, wall or stone monument that bears the place's name is NOT bad: it is the best picture there is); or its subject is a person or a group of people posing; or it is dark, blurred or dull (bare ground, only treetops, an empty car park).
- "pin": true if a map pin or marker is drawn on it.
- "people": true if a child, or anyone in a swimsuit or without a shirt, is near enough to be made out, playing or bathing, even from behind.
- "same_as": the lower number of a photograph here that shows the same view, else null.
- "appeal": 0 to 10, how much it makes one want to look at this place.
Return JSON only: {"photos":[{"n":1,"bad":false,"pin":false,"people":false,"same_as":null,"appeal":7}]}`;
}

export interface Verdict {
  bad: boolean;
  pin: boolean;
  /** Somebody's child, or a bather: a stranger who is on no card of ours. */
  people: boolean;
  sameAs: number | null;
  appeal: number;
}

/** The check's answer by position. One it did not answer for is not used. */
export function readCheck(answer: unknown, n: number): (Verdict | null)[] {
  const said = new Map(list(record(answer).photos).map((p) => [Number(p.n), p]));
  return Array.from({ length: n }, (_, i) => {
    const p = said.get(i + 1);
    if (!p) return null;
    return {
      bad: p.bad === true,
      pin: p.pin === true,
      people: p.people === true,
      sameAs: typeof p.same_as === 'number' ? p.same_as : null,
      appeal: Number(p.appeal) || 0,
    };
  });
}

const LEAST_APPEAL = 5;
export const passes = (v: Verdict | null): v is Verdict =>
  !!v && !v.bad && !v.pin && !v.people && v.sameAs === null && v.appeal >= LEAST_APPEAL;

/** What the card shows of the community's own: at most two of a kind and five in all, in the order of `KINDS`. */
export function ownPhotos(
  picked: readonly Found[],
  verdicts: readonly (Verdict | null)[],
): Checked[] {
  const count = new Map<Kind, number>();
  return picked
    .flatMap((f, i): Checked[] => {
      const v = verdicts[i] ?? null;
      return passes(v) ? [{ ...f, ...v }] : [];
    })
    .sort((a, b) => b.appeal - a.appeal)
    .filter((f) => {
      const n = (count.get(f.kind) ?? 0) + 1;
      count.set(f.kind, n);
      return n <= 2;
    })
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.appeal - a.appeal)
    .slice(0, AT_MOST);
}

/** An unusual kind goes before a common one only when it is a good picture itself. */
const GOOD_COVER = 7;

/**
 * A place's photographs with its card's cover first, the rest as they stood.
 * The cover is the one a reviewer chose (`cover_at`, the last chosen where
 * there are more; phase1567). Where none was, the card shows one (owner 2026-12-30: 「不要视频 就一张最好的照片当封面就行」): the
 * most appealing of the kinds few communities have, else the most appealing of
 * the common ones. By appeal alone it was a pool, or a gym, more often than
 * not. A landmark only where the community has none of its own; landmarks, and
 * photographs that are even, keep the order they were stored in.
 */
export function coverFirst<T extends { kind: string; appeal: unknown; cover_at: string | null }>(
  photos: readonly T[],
): T[] {
  const chosen = (p: T) => (p.cover_at ? Date.parse(p.cover_at) : 0);
  const worth = ({ kind, appeal }: T) => {
    if (!isKind(kind)) return 0;
    const a = Number(appeal) || 0;
    return (UNUSUAL.includes(kind) && a >= GOOD_COVER ? 200 : 100) + a;
  };
  const [cover] = [...photos].sort((a, b) => chosen(b) - chosen(a) || worth(b) - worth(a));
  return cover ? [cover, ...photos.filter((p) => p !== cover)] : [];
}

// ── landmarks ───────────────────────────────────────────────────────────────

export const LANDMARK_TYPES: ReadonlySet<string> = new Set([
  'amphitheatre',
  'amusement_park',
  'aquarium',
  'arena',
  'art_museum',
  'beach',
  'botanical_garden',
  'bridge',
  'city_hall',
  'city_view',
  'concert_hall',
  'courthouse',
  'cultural_landmark',
  'garden',
  'golf_course',
  'hiking_area',
  'historical_landmark',
  'historical_place',
  'history_museum',
  'island',
  'lake',
  'library',
  'marina',
  'monument',
  'mountain_peak',
  'museum',
  'national_park',
  'natural_feature',
  'nature_preserve',
  'observation_deck',
  'opera_house',
  'park',
  'performing_arts_theater',
  'plaza',
  'river',
  'scenic_spot',
  'sculpture',
  'ski_resort',
  'stadium',
  'state_park',
  'tourist_attraction',
  'visitor_center',
  'zoo',
]);

const NOT_A_VIEW =
  /\b(sign|plaque|map|poster|church|person|people|man|woman|child|children|dog|night|christmas|holiday|decorat\w*|carnival|crowd|stage|interior|inside|storefront|parking lot)\b/i;

/**
 * A stored photograph a card may show, by what the film pipeline's reader
 * wrote of it. Wikimedia's are left out (owner 2026-12-30: 「不要wiki上质量不行」).
 */
export function landmarkPhotoOk(p: {
  source: string;
  ai_score: number | null;
  ai_tags: unknown;
  width_px: number | null;
  height_px: number | null;
}): boolean {
  const t = record(p.ai_tags);
  const none = (v: unknown) => !Array.isArray(v) || v.length === 0;
  return (
    p.source !== 'wikimedia_commons' &&
    t.usable === true &&
    (p.ai_score ?? 0) >= 0.85 &&
    ['landscape', 'aerial', 'storefront', 'other'].includes(String(t.primary_category)) &&
    ['none', 'undefined', 'null'].includes(String(t.residential_scope)) &&
    none(t.text) &&
    none(t.pins) &&
    record(t.view).light !== 'night' &&
    Math.min(p.width_px ?? 0, p.height_px ?? 0) >= 700 &&
    !NOT_A_VIEW.test(typeof t.description === 'string' ? t.description : '')
  );
}

export interface Landmark {
  name: string;
  type: string;
  lat: number;
  lng: number;
  /** How many people rated it on Google. */
  ratings: number;
  photoId: string;
}

export function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const east = Math.cos((a.lat * Math.PI) / 180) * 69.17;
  return Math.hypot((a.lat - b.lat) * 69, (a.lng - b.lng) * east);
}

/** Two landmarks nearer than this are one place under two names. */
const APART_MILES = 0.5;

/**
 * The landmarks that stand in for a place: the nearest, where being well known
 * is worth up to a mile and a half, and a library only when nothing else is
 * near. There is no limit to how far: a place with sales has a card.
 */
export function nearestLandmarks(
  at: { lat: number; lng: number },
  landmarks: readonly Landmark[],
  n: number,
  within = Number.POSITIVE_INFINITY,
): (Landmark & { miles: number })[] {
  const out: (Landmark & { miles: number })[] = [];
  if (n <= 0) return out;
  const reach = (l: Landmark & { miles: number }) =>
    l.miles - Math.min(Math.log10(l.ratings + 1), 4) * 0.4 + (l.type === 'library' ? 1.5 : 0);
  const near = landmarks
    .map((l) => ({ ...l, miles: miles(at, l) }))
    .filter((l) => l.miles <= within)
    .sort((a, b) => reach(a) - reach(b));
  for (const l of near) {
    if (out.some((o) => miles(o, l) <= APART_MILES)) continue;
    out.push(l);
    if (out.length === n) break;
  }
  return out;
}
