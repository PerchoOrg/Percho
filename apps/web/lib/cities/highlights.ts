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
  /** From the city's research (phase875): its id there, and what it said of it for the film. */
  research_id?: string;
  film_priority?: 'hero' | 'supporting' | 'context';
  visual_hook?: string;
  buyer_relevance?: string;
}

/** The synthetic place a neighbourhood's listing-gallery photos are filed under. */
export function homesPlaceId(cityId: string, name: string): string {
  return `percho:city:${cityId}:homes:${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
}

const text = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const link = (v: unknown): string | undefined =>
  typeof v === 'string' && /^https?:\/\/\S+$/.test(v.trim()) ? v.trim() : undefined;

/** The kinds research said it could not fill, and why. PURE. */
export function parseSkipped(answer: unknown): Array<{ bucket: string; why: string }> {
  const list = (answer as { skipped?: unknown } | null)?.skipped;
  if (!Array.isArray(list)) return [];
  return (list as Array<Record<string, unknown> | null>).flatMap((raw) => {
    const kind = text(raw?.kind, 40);
    const why = text(raw?.why, 240);
    return kind && why ? [{ bucket: kind, why }] : [];
  });
}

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

/** The highlights a run holds, from whichever step last wrote them. */
export function highlightsOf(stepResults: unknown): CityHighlight[] {
  const steps = (stepResults ?? {}) as {
    profile?: { highlights?: CityHighlight[] };
    resolve?: { highlights?: CityHighlight[] };
  };
  // `profile` checks research's highlights since phase875 (before, it ran
  // ahead of research and held none).
  return steps.profile?.highlights?.length
    ? steps.profile.highlights
    : (steps.resolve?.highlights ?? []);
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
