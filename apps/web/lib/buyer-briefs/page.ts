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

/**
 * The brief under the page's title: "$650K – $850K", "4+ bedrooms", "North
 * Gwinnett High" — and, where the buyer asked, the year, the place to stay
 * near and what they would rather have.
 */
export function briefWords(
  brief: Conditions & Partial<Pick<PickBrief, 'anchor' | 'oneLevel' | 'noHoa'>>,
): string[] {
  const { min, max } = brief.price;
  return [
    min > 0 ? `${usdPrice(min)} – ${usdPrice(max)}` : `Under ${usdPrice(max)}`,
    ...(brief.bedsMin > 1 ? [`${brief.bedsMin}+ bedrooms`] : []),
    ...(brief.high.length > 0 ? [`${brief.high.join(' or ')} High`] : []),
    ...(brief.middle.length > 0 ? [`${brief.middle.join(' or ')} Middle`] : []),
    ...(brief.builtSince !== undefined
      ? [
          brief.builtRequired
            ? `Built ${brief.builtSince} or later`
            : `Built ${brief.builtSince} or later preferred`,
        ]
      : []),
    ...(brief.anchor ? [`Within ${brief.anchor.minutes} min of ${brief.anchor.name}`] : []),
    ...(brief.oneLevel ? ['One level preferred'] : []),
    ...(brief.noHoa ? ['No HOA preferred'] : []),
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
  /** What the brief prefers, and what the community's association asks a month where known. */
  prefers?: { oneLevel?: boolean; noHoa?: boolean; duesMonthly?: number | null },
): string[] {
  if (!facts) return [];
  const { built, sold, drive } = facts;
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    ...(drive && anchor ? [`${drive.min} min to ${anchor}`] : []),
    ...(prefers?.oneLevel && facts.oneLevel
      ? [`${count(facts.oneLevel, 'one-level home', 'one-level homes')} for sale or sold this year`]
      : []),
    // An association or none, and what it asks: facts of the place, for the buyer to weigh.
    ...(prefers?.noHoa
      ? facts.noHoa
        ? [`${count(facts.noHoa, 'home', 'homes')} with no HOA for sale or sold this year`]
        : prefers.duesMonthly
          ? [`HOA about $${Math.round(prefers.duesMonthly)} a month`]
          : []
      : []),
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

/**
 * What a home's own listing says of the things the brief prefers: "One
 * level", "No HOA" or what its association asks a month. Empty for a brief
 * that prefers neither.
 */
export function homeTags(
  home: { oneLevel: boolean; hoa: { none: boolean; monthly: number | null } | null },
  brief: Pick<PickBrief, 'oneLevel' | 'noHoa'>,
): string[] {
  return [
    ...(brief.oneLevel && home.oneLevel ? ['One level'] : []),
    ...(brief.noHoa && home.hoa
      ? home.hoa.none
        ? ['No HOA']
        : home.hoa.monthly
          ? [`HOA $${Math.round(home.hoa.monthly)}/mo`]
          : []
      : []),
  ];
}
