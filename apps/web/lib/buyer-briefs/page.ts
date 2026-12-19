/**
 * A buyer's brief on their Community Picks page (phase1063) — pure. The brief
 * and how it is matched against the feed is `./match.ts`; this is what the
 * page does with the one a list holds (`community_picks.brief`): which of a
 * community's stored homes it shows, and the words it prints.
 */
import type { BriefPlaceFacts, PickBrief } from '@/lib/zod/buyer-brief';
import { usdPrice } from '@percho/shared/money';

/** What the page knows of a stored home (`listings`, `home_details`). */
export interface BriefHome {
  price: number | null;
  beds: number | null;
  /** The schools the listing names; null when it names none. */
  high: string | null;
  middle: string | null;
  /** The year built and the listing's word on its state, where the caller holds them. */
  built?: number | null;
  condition?: readonly string[];
}

const named = (value: string | null, names: readonly string[]) =>
  names.length === 0 ||
  // A listing that names no school is not held against a community chosen for its zone.
  value === null ||
  names.some((n) => value.toLowerCase().includes(n.toLowerCase()));

type Conditions = Pick<
  PickBrief,
  'price' | 'bedsMin' | 'high' | 'middle' | 'builtSince' | 'builtRequired'
>;

export function homeFitsBrief(home: BriefHome, brief: Conditions): boolean {
  return (
    home.price !== null &&
    home.price >= brief.price.min &&
    home.price <= brief.price.max &&
    (home.beds ?? 0) >= brief.bedsMin &&
    named(home.high, brief.high) &&
    named(home.middle, brief.middle) &&
    (!brief.builtRequired ||
      homeFreshness({ built: home.built ?? null, condition: home.condition ?? [] }, brief) ===
        'new')
  );
}

/** The brief under the page's title: "$650K – $850K", "4+ bedrooms", "North Gwinnett High". */
export function briefWords(brief: Conditions): string[] {
  const { min, max } = brief.price;
  return [
    min > 0 ? `${usdPrice(min)} – ${usdPrice(max)}` : `Under ${usdPrice(max)}`,
    ...(brief.bedsMin > 1 ? [`${brief.bedsMin}+ bedrooms`] : []),
    ...(brief.high.length > 0 ? [`${brief.high.join(' or ')} High`] : []),
    ...(brief.middle.length > 0 ? [`${brief.middle.join(' or ')} Middle`] : []),
  ];
}

/**
 * Why a community is on the page, from the feed's count: "Built 2019–2022",
 * "4 homes that fit sold here in the past year". Empty when nothing was read
 * of it.
 */
export function basisWords(
  facts: BriefPlaceFacts | undefined,
  /** Where the buyer wants to stay near, when the brief names a place: "Duluth". */
  anchor?: string,
): string[] {
  if (!facts) return [];
  const { built, sold, drive } = facts;
  return [
    ...(drive && anchor ? [`${drive.min} min to ${anchor}`] : []),
    ...(built
      ? [built.from === built.to ? `Built ${built.from}` : `Built ${built.from}–${built.to}`]
      : []),
    ...(sold > 0
      ? [`${sold} ${sold === 1 ? 'home that fits' : 'homes that fit'} sold here in the past year`]
      : []),
  ];
}

/** New, or redone, by the listing's own word and the brief's year; null for neither. */
export function homeFreshness(
  home: { built: number | null; condition: readonly string[] },
  brief: Pick<PickBrief, 'builtSince'>,
): 'new' | 'redone' | null {
  if (
    home.condition.some((c) => /^(new construction|under construction|to be built)$/i.test(c)) ||
    (brief.builtSince !== undefined && (home.built ?? 0) >= brief.builtSince)
  ) {
    return 'new';
  }
  return home.condition.some((c) => /^updated\/remodeled$/i.test(c)) ? 'redone' : null;
}
