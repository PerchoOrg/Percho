import { highKey } from '@percho/shared/finder';
/**
 * The homes for sale and under contract as Filters read them (phase1653): what
 * `/api/mobile/finder/homes` sends the phone, and what a list of picks holds
 * its homes to. The rule is `@percho/shared/finder-homes`.
 *
 * Numbers and a school's name alone: no id, no address, no photo, no agent.
 *
 * Relative imports where they can be: the scripts load this outside Next's alias.
 */
import { type HomeCommunity, type LiveHome, traitBits } from '@percho/shared/finder-homes';
import { schoolKey } from '../fmls-stats/facts';
import { homeTraits, parseHomeDetails } from './home-details';

/** A listing's row, with the parts of `home_details` a filter asks for by themselves. */
export interface LiveHomeRow {
  status: string;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  lot_size: string | number | null;
  year_built: number | null;
  kind: unknown;
  main_beds: unknown;
  stories: unknown;
  basement: unknown;
  garage: unknown;
  private_pool: unknown;
  pool: unknown;
  shared: unknown;
  condition: unknown;
  hoa: unknown;
  high: unknown;
}

const known = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

/** A home as a filter reads it; null without a price. Its high school is the caller's to name. PURE. */
export function liveHomeOf(r: LiveHomeRow): LiveHome | null {
  if (!r.price) return null;
  const d =
    parseHomeDetails(
      known({
        kind: r.kind,
        garageSpaces: r.garage,
        privatePool: r.private_pool,
        communityFeatures: r.shared,
        hoa: r.hoa,
        ...(r.main_beds ? { levels: { main: { beds: r.main_beds } } } : {}),
        features: known({
          stories: r.stories,
          basement: r.basement,
          pool: r.pool,
          condition: r.condition,
        }),
      }),
    ) ?? {};
  return {
    price: r.price,
    beds: r.beds ?? 0,
    baths: Number(r.baths) || 0,
    sqft: r.sqft ?? 0,
    acres: Math.round((Number.parseFloat(String(r.lot_size ?? '')) || 0) * 100) / 100,
    built: r.year_built ?? 0,
    kind: d.kind ?? 'house',
    hoa: d.hoa?.none ? 0 : d.hoa?.annualUsd ? Math.round(d.hoa.annualUsd / 12) : null,
    traits: traitBits(homeTraits(d)),
    pending: r.status === 'pending',
    high: null,
  };
}

/** What is usual in a community: from its `community_home_facts` row and its profile's `homeFacts`. PURE. */
export function homeCommunityOf(
  facts: { search_amenities: readonly string[] } | null | undefined,
  homeFacts: unknown,
): HomeCommunity {
  const counted = typeof homeFacts === 'object' && homeFacts !== null;
  const dues = counted && 'duesMonthly' in homeFacts ? homeFacts.duesMonthly : 0;
  return {
    gated: facts?.search_amenities.includes('gated') ?? false,
    // Sales counted that name no fee: no association to speak of.
    dues: counted && typeof dues === 'number' ? dues : null,
  };
}

/** One home alone naming a school is an agent's slip as often as a school. */
const MIN_HOMES = 2;

const at = (key: string, county: string) => `${key}|${county}`;

/**
 * The high schools these homes name, each as its Where key: "Walton",
 * "Walton High" and "WALTON - COBB" in Cobb County are "Walton High School",
 * spelled as most of them do. PURE.
 */
export function highSchools(
  homes: readonly { high: string | null | undefined; county: string | undefined }[],
): (high: string | null | undefined, county: string | undefined) => string | null {
  const named = new Map<string, { county: string; homes: number; spelled: Map<string, number> }>();
  for (const { high, county } of homes) {
    const key = schoolKey(high);
    if (!key || !county) continue;
    const school = named.get(at(key, county)) ?? { county, homes: 0, spelled: new Map() };
    const said = String(high)
      .replace(/\s-\s.*$/, '')
      .replace(/( (high|school))+$/i, '')
      .trim();
    school.homes += 1;
    school.spelled.set(said, (school.spelled.get(said) ?? 0) + 1);
    named.set(at(key, county), school);
  }
  const keys = new Map<string, string>();
  for (const [id, s] of named) {
    const [most] = [...s.spelled].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (s.homes >= MIN_HOMES && most) keys.set(id, highKey(`${most[0]} High School`, s.county));
  }
  return (high, county) => keys.get(at(schoolKey(high), county ?? '')) ?? null;
}
