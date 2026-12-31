/**
 * What a basic card says — the card of a place with no film (phase1554; owner
 * 2026-12-30: 「不要视频 就一张最好的照片当封面就行」, after the photographs had
 * played as a film does for a day). One photograph fills it, with its label and
 * who took it, in the shapes the phone already reads for a film. Nothing is
 * written over its buttons (phase1585; owner: 「基础卡底部的按钮上方不要写任何文字
 * 包括价格 人口等等」): the figures stand in the block above the card.
 * PURE; the reads are `read.ts`.
 */
import { type SoldFacts, soldHomeFacts } from '@/lib/communities/profile-build';
import { wholeOf } from '@/lib/fmls-stats/facts';
import type { StoredCommunityProfile } from '@/lib/zod/community-profile';
import type { CityFundamentals } from '@percho/shared/city';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import type { Kind } from './photos';

/** One photograph of a place with no film: the first is its card's cover, the others stand by. */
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

export interface Cover {
  /** The cover alone. A list, because the phones out there read one. */
  stills: string[];
  tourSegments: Array<{ name: string; endFraction: number; distance?: string }>;
  frameCredits: FilmSubtitle[];
}

/** The cover where a film would be: its label and its credit are there from end to end. */
export function coverCard(cover: Still): Cover {
  return {
    stills: [cover.url],
    tourSegments: [
      {
        name: cover.label,
        endFraction: 1,
        ...(cover.distance ? { distance: cover.distance } : {}),
      },
    ],
    frameCredits: cover.credit
      ? [{ from: 0, to: 1, text: `${cover.credit.of}: ${cover.credit.name}` }]
      : [],
  };
}

/** A row of `community_home_facts`, as much of it as a card and a page read. */
export interface SoldRow {
  /** The feed's names the sales were found under, normalised. */
  fmls_names: string[];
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
  'fmls_names, sales, window_from, computed_at, kind_share, built, sqft, lot_acres, dues_monthly, amenity_share, beds, feature_share, price';

/**
 * A community's profile with what its homes sold for put in. The profiles of
 * places with no film were built before their sales were counted, and a row
 * made since has none: its sales alone are then its profile. `name` is the
 * community's: figures that are a larger place's say whose they are.
 */
export function withSold(
  profile: StoredCommunityProfile | null,
  row: SoldRow | null,
  name: string,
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
  const whole = wholeOf(name, row.fmls_names);
  return {
    ...(profile ?? {
      asOf: row.computed_at.slice(0, 10),
      verdict: { good: [], watch: [] },
      sources: [{ name: 'First Multiple Listing Service (FMLS)' }],
    }),
    ...(homes ? { homeFacts: homes } : {}),
    ...(facts.price ? { priceRange: facts.price } : {}),
    ...(whole ? { salesOf: whole } : {}),
  };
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
