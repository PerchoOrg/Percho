/**
 * A city's HIGHLIGHTS — what its film is made from (phase849). PURE.
 *
 * Owner 2026-12-09, on Roswell, the first city film nobody wrote: 「城市的内容
 * 不够丰富，编排也比较呆板 … 单纯从公开的网站上拿是不行的。和 community 一样，
 * 我们也需要有 research 阶段、fetch 阶段、去重处理 … 在 research 阶段，需要去把
 * 一个城市的 highlights 找到」. The eight cities before it had 77–100 places
 * and 360–550 photos each, found by hand; the pipeline's Roswell had 18 places
 * and 137 photos, and its script could only say census figures.
 *
 * A highlight is a place the city is known by, of a KIND the film has a
 * chapter for, with one fact a resident would tell a newcomer and the page
 * that says it. The research step finds them, `resolve` places them on the
 * map inside the city's limits, the fetch steps gather their photos, the
 * `profile` step checks each fact on its page, and the `script` step may say
 * a highlight only when it has the photos to show it.
 */
import type { CityFilmChapter } from '@/lib/zod/city-profile';

export const HIGHLIGHT_KINDS = [
  'signature',
  'landmark',
  'downtown',
  'events',
  'future',
  'outdoors',
  'schools',
  'homes',
  'daily',
  'commute',
] as const;
export type HighlightKind = (typeof HIGHLIGHT_KINDS)[number];

/** The film chapter a kind is told in. */
export const KIND_CHAPTER: Record<HighlightKind, CityFilmChapter> = {
  signature: 'signature',
  landmark: 'history',
  downtown: 'downtown',
  events: 'events',
  future: 'future',
  outdoors: 'outdoor',
  schools: 'schools',
  homes: 'homes',
  daily: 'daily',
  commute: 'commute',
};

/** The tour bucket a kind's place is filed under (`city_pois.intent_bucket`). */
export const KIND_BUCKET: Record<HighlightKind, string> = {
  signature: 'other',
  landmark: 'civic',
  downtown: 'civic',
  events: 'civic',
  future: 'other',
  outdoors: 'outdoor',
  schools: 'schools',
  homes: 'other',
  daily: 'daily_errands',
  commute: 'transit',
};

export interface CityHighlight {
  /** As research spelled it — Google Maps' name where it could. */
  name: string;
  kind: HighlightKind;
  /** One sentence a resident would tell a newcomer. */
  fact: string;
  /** The page that says it, and the words on it. */
  url?: string;
  quote?: string;
  /** The place's own page, for photos. */
  source?: string;
  /** Set by `resolve`: where Google places it. Null for a neighbourhood. */
  place_id?: string | null;
  /** Set by `profile`: the cited page was read and says the fact. */
  verified?: boolean;
  /** From the film's direction (phase856): the pictures it needs. */
  shots?: string[];
  /** The direction's id for it ("H3"), which its beats name. */
  story_id?: string;
}

/** The synthetic place a neighbourhood's listing-gallery photos are filed under. */
export function homesPlaceId(cityId: string, name: string): string {
  return `percho:city:${cityId}:homes:${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
}

/** The two questions a city is asked. One answer ran past the model's limit. */
export const HIGHLIGHT_PARTS = {
  identity: ['signature', 'landmark', 'downtown', 'events', 'future'],
  living: ['outdoors', 'schools', 'homes', 'daily', 'commute'],
} as const satisfies Record<string, readonly HighlightKind[]>;
export type HighlightPart = keyof typeof HIGHLIGHT_PARTS;

const KIND_ASK: Record<HighlightKind, string> = {
  signature:
    'signature — what people name first when they say where they live, and the towns around it do not have: 2 to 4 places that ARE it',
  landmark:
    'landmark — places where the history can still be seen: the mill, the depot, the historic homes, the old square, a museum. 4 to 6',
  downtown:
    'downtown — the heart of town: the main street, the square, the town green, city hall, the arts centre. 3 to 5',
  events:
    'events — where the year happens: the venue of the festival, the concert lawn, the market, the theatre. 2 to 4, each with what happens there and when',
  future:
    'future — what is being built now or opened in the last three years, at a place Google Maps already names. 1 to 3',
  outdoors:
    'outdoors — the parks, greenways, trails, river or lake access and preserves residents actually use. 5 to 7',
  schools:
    'schools — the public schools that serve the city: the best-regarded ELEMENTARY (2), MIDDLE (2) and every public HIGH school, plus a college inside the city if there is one',
  homes:
    'homes — the neighbourhoods and subdivisions people ask for by name, of different ages and prices: the historic district streets, the established swim-and-tennis subdivisions, the new townhome districts. 4 to 6, spelled as a listing would spell the subdivision',
  daily:
    'daily — what makes an ordinary week easy: the hospital, the library, the recreation centre, the shopping district people actually use. 3 to 5, no chain stores',
  commute:
    'commute — how people leave town: the highway interchange, the bridge, the park-and-ride, the nearest rail station, as a place Google Maps names. 1 to 3',
};

/**
 * One of the two research questions. The answer's places are spelled for
 * Google Maps, and every one carries the page that says its fact.
 */
export function buildCityHighlightsPrompt(
  ctx: { name: string; state: string | null; lat: number | null; lng: number | null },
  part: HighlightPart,
  /** Asked once, with the `living` part: the page-after-the-film places. */
  knownAsk?: string,
): string {
  const state = ctx.state ?? 'GA';
  const coord =
    ctx.lat != null && ctx.lng != null
      ? ` (town centre ${ctx.lat.toFixed(4)}, ${ctx.lng.toFixed(4)})`
      : '';
  const kinds = HIGHLIGHT_PARTS[part];
  return `Research the city of ${ctx.name}, ${state}${coord} for a two-minute film aimed at a family deciding whether to move there. Search the web and read the pages you cite: the city's official site, its visitors' or tourism site, its parks department, the school district, the historical society, local news.

Find the city's HIGHLIGHTS — the places a resident would take a newcomer to, and what they would say there. Not a directory: what this city has that the next town does not.

KINDS — answer every one:
${kinds.map((k) => `  ${KIND_ASK[k]}`).join('\n')}

RULES
- Every highlight is a PLACE with a name, inside ${ctx.name} (a school may sit just outside it). Spell the name exactly as Google Maps does; give no street address.
- "fact": ONE sentence, at most 28 words, that a resident would say there — concrete and checkable: a year, a length, a count, what happens, what it was. No praise words (vibrant, charming, beloved, hidden gem), no ratings, nothing about who lives there, no crime or safety.
- "url": the page you read the fact on, and "quote": 10 to 25 consecutive words copied exactly from that page that state it. If no page says it, leave the highlight out.
- "source": the place's OWN page (the park's page on the city site, the venue's site, the school's site) — where its photographs are. Omit if it has none.
- No places of worship, of any religion. No single shops or restaurants unless the place is itself the landmark; a street or district of them is one highlight.
- Do not repeat a place across kinds: file it under the kind it matters most for.${knownAsk ? `\n\n${knownAsk}` : ''}

OUTPUT — JSON only, no fences, no preamble
{
  "narrative_angle": "one honest, specific sentence on what makes this city itself",
  "city_site": "the city's official website",
  "visit_site": "its visitors' / tourism site — omit if none",${knownAsk ? '\n  "known": [{"name": "exact Google Maps name", "kind": "outdoors|do|eat|shop|errands", "highlight": "one sentence, 18 words at most"}],' : ''}
  "highlights": [{
    "name": "exact Google Maps name",
    "kind": "${kinds.join('|')}",
    "fact": "one sentence, at most 28 words",
    "url": "the page that says it",
    "quote": "10 to 25 words copied from that page",
    "source": "the place's own page, for photos"
  }]
}`;
}

const text = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const link = (v: unknown): string | undefined =>
  typeof v === 'string' && /^https?:\/\/\S+$/.test(v.trim()) ? v.trim() : undefined;

/**
 * The highlights in a research answer: named, of a known kind, with a fact;
 * one per name, the first kind it was filed under.
 */
export function parseHighlights(answer: unknown): CityHighlight[] {
  const list = (answer as { highlights?: unknown } | null)?.highlights;
  if (!Array.isArray(list)) return [];
  const out: CityHighlight[] = [];
  const seen = new Set<string>();
  for (const raw of list as Array<Record<string, unknown> | null>) {
    const name = text(raw?.name, 120);
    const fact = text(raw?.fact, 240);
    const kind = raw?.kind as HighlightKind;
    if (!name || !fact || !HIGHLIGHT_KINDS.includes(kind)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const url = link(raw?.url);
    const quote = text(raw?.quote, 400);
    const source = link(raw?.source);
    out.push({
      name,
      kind,
      fact,
      ...(url ? { url } : {}),
      ...(quote ? { quote } : {}),
      ...(source ? { source } : {}),
    });
  }
  return out;
}

/**
 * The highlights as research found them and `resolve` placed them — what the
 * `profile` step checks. Never its own earlier answer: a fact it restated
 * would then vouch for itself.
 */
export function researchedHighlights(stepResults: unknown): CityHighlight[] {
  return (
    (stepResults as { resolve?: { highlights?: CityHighlight[] } } | null)?.resolve?.highlights ??
    []
  );
}

/** The highlights a run holds, from whichever step last wrote them. */
export function highlightsOf(stepResults: unknown): CityHighlight[] {
  const steps = (stepResults ?? {}) as {
    profile?: { highlights?: CityHighlight[] };
    resolve?: { highlights?: CityHighlight[] };
  };
  // Since phase856 `profile` runs before research, on no highlights at all.
  return steps.profile?.highlights?.length
    ? steps.profile.highlights
    : (steps.resolve?.highlights ?? []);
}

/** The kind a direction's chapter is fetched as. */
const CHAPTER_KIND: Record<CityFilmChapter, HighlightKind> = {
  overview: 'signature',
  signature: 'signature',
  history: 'landmark',
  growth: 'landmark',
  future: 'future',
  downtown: 'downtown',
  events: 'events',
  outdoor: 'outdoors',
  daily: 'daily',
  schools: 'schools',
  homes: 'homes',
  commute: 'commute',
};

/**
 * The places the film's direction chose, as the fetch steps read highlights
 * (phase856). Owner 2026-12-09: 「用比较好的大模型定下基调 … 然后结合管线去取
 * 对应的内容」 — the direction decides which places; the pipeline gets their
 * pictures. Its facts are carried unchecked: the figures the film prints come
 * from the profile. PURE.
 */
export function highlightsFromStory(story: {
  highlights: ReadonlyArray<{
    id: string;
    name: string;
    chapter: CityFilmChapter;
    why: string;
    facts: ReadonlyArray<{ text: string; url?: string; quote?: string }>;
    shots: readonly string[];
  }>;
}): CityHighlight[] {
  return story.highlights.map((h) => {
    const fact = h.facts[0];
    return {
      name: h.name,
      kind: CHAPTER_KIND[h.chapter] ?? 'signature',
      fact: fact?.text || h.why,
      ...(fact?.url ? { url: fact.url } : {}),
      ...(fact?.quote ? { quote: fact.quote } : {}),
      shots: [...h.shots],
      story_id: h.id,
    };
  });
}

/** Usable photos a highlight needs before the film may show it. */
export const FILM_READY_PHOTOS = 3;
/** A school is shown with whatever it has: Google and its own site hold few. */
export const FILM_READY_SCHOOL_PHOTOS = 1;

export interface HighlightCoverage {
  name: string;
  kind: HighlightKind;
  chapter: CityFilmChapter;
  fact: string;
  verified: boolean;
  /** Photos fetched, and those the rules left usable. */
  photos: number;
  usable: number;
  /** By where they came from: google_places, city_site, wikimedia_commons … */
  sources: Record<string, number>;
  ready: boolean;
  /** Why not, in a few words. */
  missing: string | null;
}

/**
 * Each highlight against the photos it has. A highlight is film-ready when
 * its fact stood and it has the photos to carry a line.
 */
export function highlightCoverage(
  highlights: readonly CityHighlight[],
  /** Photos by the place they are filed under (`pois.google_place_id`). */
  photos: ReadonlyMap<string, ReadonlyArray<{ usable: boolean; source: string }>>,
  /** Whether `profile` has checked the facts yet. */
  factsChecked: boolean,
): HighlightCoverage[] {
  return highlights.map((h) => {
    const own = (h.place_id ? photos.get(h.place_id) : undefined) ?? [];
    const usable = own.filter((p) => p.usable).length;
    const sources: Record<string, number> = {};
    for (const p of own) sources[p.source] = (sources[p.source] ?? 0) + 1;
    const need = h.kind === 'schools' ? FILM_READY_SCHOOL_PHOTOS : FILM_READY_PHOTOS;
    const missing = !h.place_id
      ? 'not found on the map'
      : usable < need
        ? `${usable} usable photo${usable === 1 ? '' : 's'} — needs ${need}`
        : factsChecked && !h.verified
          ? 'its page does not say the fact — shown, not said'
          : null;
    return {
      name: h.name,
      kind: h.kind,
      chapter: KIND_CHAPTER[h.kind],
      fact: h.fact,
      verified: h.verified === true,
      photos: own.length,
      usable,
      sources,
      ready: !!h.place_id && usable >= need,
      missing,
    };
  });
}
