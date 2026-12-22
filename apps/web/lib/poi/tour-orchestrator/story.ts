/**
 * The story a community's film tells (phase673). PURE.
 *
 * Owner 2026-12-04: 「视频本身是讲故事 不要千篇一律 根据小区的位置价位环境 有变化
 * 的叙事方式 poi的照片只是辅助这个叙事」. Until now every film had one shape —
 * the community, then the surroundings in time-of-day order — and the only
 * thing that varied was the narrator's free-text "angle".
 *
 * A story is chosen from the community's own facts and decides three things:
 *  - `lead`: the kinds of place the film reaches for first, both when places
 *    compete for the budget and when the act's chapters are ordered;
 *  - `brief`: what the narration is about, handed to the script writer;
 *  - `key` and `why`, saved with the plan so a person can see what was chosen.
 * The community's own act still opens every film (owner 2026-11-22).
 */

export type StoryKey = 'water' | 'club' | 'value' | 'town' | 'schools' | 'outdoors' | 'everyday';

export interface Story {
  key: StoryKey;
  /**
   * Buckets, most wanted first; the rest keep their usual order after. A shop's
   * kind never plays before a place's, whatever its rank here (`leadChapters`,
   * phase799): the town and club stories led with dining and the gym, and their
   * films went from the community straight into shops.
   */
  lead: readonly string[];
  /** For the narration prompt. */
  brief: string;
  /** Why this story, in the facts' own terms — saved with the plan. */
  why: string;
}

export interface StoryPlace {
  name: string;
  bucket: string;
  /** Google's primary type, when known. */
  type: string | null;
  types?: readonly string[];
  miles: number | null;
}

export interface StoryFacts {
  /** The community's name, which says nothing of what it has: River Rock has no river. */
  name?: string | null;
  /** The community's own places and what their photos show. */
  ownWords: readonly string[];
  /** Places around it, film candidates and others. */
  places: readonly StoryPlace[];
  /** The card's price, in dollars (median asking or the estimate). */
  priceUsd?: number | null;
  /** The town's typical home value, in dollars. */
  townUsd?: number | null;
  townName?: string | null;
  /** The best school percentile on the Explore page, 0–100. */
  schoolPercentile?: number | null;
  /** Minutes to the nearest highway on-ramp. */
  highwayMin?: number | null;
  highwayName?: string | null;
}

const WATER_WORDS =
  /\b(lake|lakefront|lakeside|dock|marina|boat|river|riverfront|waterfront|beach)\b/i;
const CLUB_WORDS = /\b(golf|country club|fairway|clubhouse golf)\b/i;
/** Within this of a centre, the centre is part of daily life. */
const TOWN_MILES = 3;
/** A price this far under the town's typical home is the story. */
const VALUE_RATIO = 0.7;

const isCentre = (p: StoryPlace) =>
  p.type === 'shopping_mall' || (p.types ?? []).includes('shopping_mall');

/** Pick the story. The first that fits wins; the order is the point. */
export function chooseStory(f: StoryFacts): Story {
  const near = (p: StoryPlace, mi: number) => p.miles !== null && p.miles <= mi;
  const commute =
    f.highwayMin != null && f.highwayMin <= 8 && f.highwayName
      ? ` ${f.highwayName} is ${f.highwayMin} minutes away; say so once, late.`
      : '';

  const own = f.name
    ? f.ownWords.map((w) => w.toLowerCase().replace((f.name as string).toLowerCase(), ' '))
    : f.ownWords;
  const water = own.some((w) => WATER_WORDS.test(w))
    ? 'its own water'
    : // A lake, a river, a marina: Trilith's film was all water for a "pond
      // lookout", with the studio next door unsaid (phase1139).
      f.places.find((p) => p.bucket === 'waterfront' && near(p, 1.5) && WATER_WORDS.test(p.name))
        ?.name;
  if (water) {
    return {
      key: 'water',
      lead: ['waterfront', 'outdoor', 'dining'],
      why: `water: ${water}`,
      brief: `THE STORY IS THE WATER (${water}). Life here turns on how close it is: open and close the surroundings on it, and let the other places hang off that.${commute}`,
    };
  }

  const club = f.ownWords.find((_, i) => CLUB_WORDS.test(own[i] ?? ''));
  if (club) {
    return {
      key: 'club',
      lead: ['outdoor', 'kids', 'fitness', 'dining'],
      why: `club: ${club}`,
      brief: `THE STORY IS CLUB LIFE — the course and the clubhouse are the community's centre. The surroundings are where the rest of the week happens: dinner, the gym, the park.${commute}`,
    };
  }

  if (
    f.priceUsd &&
    f.townUsd &&
    f.priceUsd <= f.townUsd * VALUE_RATIO &&
    (f.schoolPercentile ?? 0) >= 80
  ) {
    const share = Math.round((f.priceUsd / f.townUsd) * 100);
    return {
      key: 'value',
      lead: ['schools', 'outdoor', 'daily_errands', 'shopping'],
      why: `value: ${share}% of ${f.townName ?? 'the town'}'s typical home, schools in the top ${Math.max(1, Math.round(100 - (f.schoolPercentile ?? 0)))}%`,
      brief: `THE STORY IS WHAT THIS PRICE BUYS IN ${(f.townName ?? 'this town').toUpperCase()}: the same schools, parks and errands as homes that cost far more. Do not quote a price or a percentage — the card does that. Show it: the schools, the parks, the everyday stops, each close.${commute}`,
    };
  }

  const centres = f.places.filter((p) => isCentre(p) && near(p, TOWN_MILES));
  if (centres.length > 0) {
    const names = centres
      .slice(0, 2)
      .map((c) => c.name)
      .join(' and ');
    return {
      key: 'town',
      lead: ['outdoor', 'civic', 'kids', 'dining', 'shopping', 'nightlife'],
      why: `town: ${names}`,
      brief: `THE STORY IS QUIET STREETS A SHORT DRIVE FROM ${names.toUpperCase()}: home is calm, and the evening out is minutes away. Move from the quiet of the community to the life around it.${commute}`,
    };
  }

  if ((f.schoolPercentile ?? 0) >= 90) {
    return {
      key: 'schools',
      lead: ['schools', 'kids', 'outdoor'],
      why: `schools: top ${Math.max(1, Math.round(100 - (f.schoolPercentile ?? 0)))}%`,
      brief: `THE STORY IS THE SCHOOLS AND THE PLACES AROUND THEM — campuses, parks, playgrounds. Describe the places, never who attends them.${commute}`,
    };
  }

  const parks = f.places.filter((p) => p.bucket === 'outdoor' && near(p, 2));
  if (parks.length >= 3) {
    return {
      key: 'outdoors',
      lead: ['outdoor', 'kids', 'waterfront'],
      why: `outdoors: ${parks.length} parks within 2 mi`,
      brief: `THE STORY IS THE OUTDOORS — ${parks.length} parks and trails within two miles. Let the green carry the film; the shops are an aside.${commute}`,
    };
  }

  return {
    key: 'everyday',
    lead: ['schools', 'outdoor', 'daily_errands'],
    why: 'everyday',
    brief: `THE STORY IS AN ORDINARY WEEK HERE — the school, the park, the grocery — told plainly and close.${commute}`,
  };
}

/** "$442K" / "$1.2M" → dollars. PURE. */
export function parseUsd(display: unknown): number | null {
  if (typeof display !== 'string') return null;
  const m = display.replace(/,/g, '').match(/\$?\s*([\d.]+)\s*([KkMm])?/);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const unit = m[2]?.toUpperCase();
  return unit === 'M' ? n * 1_000_000 : unit === 'K' ? n * 1_000 : n;
}
