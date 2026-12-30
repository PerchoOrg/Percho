/**
 * What a basic card says — the card of a place with no film (phase1553; owner
 * 2026-12-30: 「卡要占满 和视频完全一样的感觉」, on `/demos/basic-cards-v3`). It
 * plays its photographs as a film plays, so it is sent as a film is: a stretch
 * of the whole for each photograph, with the place's label, one line and who
 * took it, in the shapes the phone already reads for a film. PURE; the reads
 * are `read.ts`.
 */
import { type SoldFacts, soldHomeFacts } from '@/lib/communities/profile-build';
import type { StoredCommunityProfile } from '@/lib/zod/community-profile';
import type { CityFundamentals } from '@percho/shared/city';
import type { HomeAmenity } from '@percho/shared/community-profile';
import { usdShort } from '@percho/shared/money';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import type { Kind } from './photos';

/** One photograph of a card, in the order it is shown. */
export interface Still {
  id: string;
  url: string;
  thumbUrl: string;
  /** What it shows: "Entrance", or a landmark's name. */
  label: string;
  /** "0.6 mi": a landmark near a community. */
  distance?: string;
  /** Who took it. */
  credit?: { of: 'Listing photo' | 'Google Photo'; name: string };
}

/** What a community's own photograph is of, as its label says it. */
export const KIND_LABEL: Record<Kind, string> = {
  entrance: 'Entrance',
  overview: 'From the air',
  clubhouse: 'Clubhouse',
  golf: 'Golf course',
  water: 'On the water',
  courts: 'Courts',
  playground: 'Playground',
  green: 'Green space',
  street: 'Street',
  pool: 'Pool',
};

export interface TimedStills {
  stills: string[];
  tourSegments: Array<{ name: string; endFraction: number; distance?: string }>;
  subtitles: FilmSubtitle[];
  frameCredits: FilmSubtitle[];
}

const part = (i: number, n: number) => Math.round((i / n) * 10000) / 10000;

/** The photographs as a film's stretches, one line over each while there are lines. */
export function timedStills(stills: readonly Still[], lines: readonly string[]): TimedStills {
  const n = stills.length;
  const at = (i: number) => ({ from: part(i, n), to: part(i + 1, n) });
  return {
    stills: stills.map((s) => s.url),
    tourSegments: stills.map((s, i) => ({
      name: s.label,
      endFraction: part(i + 1, n),
      ...(s.distance ? { distance: s.distance } : {}),
    })),
    subtitles: lines.slice(0, n).map((text, i) => ({ ...at(i), text })),
    frameCredits: stills.flatMap((s, i) =>
      s.credit ? [{ ...at(i), text: `${s.credit.of}: ${s.credit.name}` }] : [],
    ),
  };
}

const AMENITY_WORD: Record<HomeAmenity, string> = {
  pool: 'pool',
  tennis: 'tennis',
  pickleball: 'pickleball',
  clubhouse: 'clubhouse',
  golf: 'golf',
  lake: 'lake',
  gated: 'gated entry',
  playground: 'playground',
  trails: 'trails',
  dogpark: 'dog park',
  fitness: 'fitness center',
};

/** "Pool, tennis, clubhouse and pickleball". */
function listed(words: readonly string[]): string {
  const last = words.at(-1) ?? '';
  const said = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${last}` : last;
  return said.charAt(0).toUpperCase() + said.slice(1);
}

const upTo = (lo: string, hi: string) => (lo === hi ? lo : `${lo} to ${hi}`);

/**
 * A community's lines: what its homes sold for, what it shares, how large the
 * homes are and when they were built. All of it counted from its own sales
 * (`community_home_facts`); a figure it does not have leaves its line out.
 */
export function communityLines(
  sold: Pick<StoredCommunityProfile, 'homeFacts' | 'priceRange'>,
): string[] {
  const { homeFacts: homes, priceRange: price } = sold;
  const lines: string[] = [];
  if (price) {
    const range = upTo(usdShort(price.lo), usdShort(price.hi));
    lines.push(price.basis === 'sold' ? `Sold for ${range}` : `Asking ${range}`);
  }
  const shared = (homes?.amenities ?? []).slice(0, 4).map((a) => AMENITY_WORD[a]);
  if (shared.length > 0) lines.push(listed(shared));
  if (homes?.beds) {
    const beds = `${upTo(String(homes.beds.lo), String(homes.beds.hi))} bedrooms`;
    const size = homes.sqft
      ? `, about ${(Math.round(homes.sqft.mid / 100) * 100).toLocaleString('en-US')} sq ft`
      : '';
    lines.push(`${beds}${size}`);
  }
  if (homes?.built) {
    const { lo, hi } = homes.built;
    lines.push(lo === hi ? `Built in ${lo}` : `Built ${lo} to ${hi}`);
  }
  return lines;
}

/** A row of `community_home_facts`, as much of it as a card and a page read. */
export interface SoldRow {
  sales: number;
  window_from: string;
  computed_at: string;
  kind_share: unknown;
  built: unknown;
  sqft: unknown;
  lot_acres: unknown;
  dues_monthly: unknown;
  amenity_share: unknown;
  beds: unknown;
  feature_share: unknown;
  price: unknown;
}
export const SOLD_COLUMNS =
  'sales, window_from, computed_at, kind_share, built, sqft, lot_acres, dues_monthly, amenity_share, beds, feature_share, price';

/**
 * A community's profile with what its homes sold for put in. The profiles of
 * places with no film were built before their sales were counted, and a row
 * made since has none: its sales alone are then its profile.
 */
export function withSold(
  profile: StoredCommunityProfile | null,
  row: SoldRow | null,
): StoredCommunityProfile | null {
  if (!row) return profile;
  // Written by `build-community-facts.ts` in these shapes, as `upsert-community-profile.ts` reads them.
  const facts = {
    sales: row.sales,
    from: row.window_from,
    kindShare: row.kind_share,
    built: row.built,
    sqft: row.sqft,
    lotAcres: row.lot_acres,
    duesMonthly: row.dues_monthly,
    amenityShare: row.amenity_share,
    beds: row.beds,
    featureShare: row.feature_share,
    price: row.price,
  } as SoldFacts;
  const homes = soldHomeFacts(facts);
  return {
    ...(profile ?? {
      asOf: row.computed_at.slice(0, 10),
      verdict: { good: [], watch: [] },
      sources: [{ name: 'First Multiple Listing Service (FMLS)' }],
    }),
    ...(homes ? { homeFacts: homes } : {}),
    ...(facts.price ? { priceRange: facts.price } : {}),
  };
}

const ordinal = (n: number) => {
  const tens = n % 100;
  const end = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${end}`;
};

/** "20.1M people, the largest metro area in the U.S." */
export function areaSizeLine(people: string, rank: number | null): string {
  if (rank === null) return `${people} people`;
  const place = rank === 1 ? 'largest' : `${ordinal(rank)} largest`;
  return `${people} people, the ${place} metro area in the U.S.`;
}

/** The fundamentals of a city nobody has researched: every section of its page is then left out. */
export const NO_FUNDAMENTALS: CityFundamentals = {
  tagline: '',
  summary: '',
  locationNote: '',
  rankings: [],
  stats: [],
  compare: { against: '', rows: [], source: { name: '', url: '' } },
  history: [],
  growth: { series: [], takeaway: '', source: { name: '', url: '' } },
  education: { schools: [], measure: '', rows: [], note: '' },
  gettingAround: [],
  planning: [],
  sources: [],
};
