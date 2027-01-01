/**
 * A metro area, as the apps read it (phase1461).
 *
 * Two wire shapes, types only:
 *
 *   - its CARD in the feed: a geo unit of level "area" (`apps/mobile/lib/feed/
 *     geo-unit.ts`), sent in the feed pool's `areas` field — a field of its
 *     own, so that a build from before it reads none of them. Such a unit has
 *     `areaSlug` and never `citySlug`: nothing that opens a city's page or
 *     its places is offered an area. Its own film is shared by its own link
 *     (`/watch/area/<slug>`, phase1467).
 *   - its PAGE: `GET /api/mobile/area/<slug>`, `AreaDetailDTO` below.
 *
 * The card's four figures are the same for every area and come from national
 * sources by code (`apps/web/lib/cities/area-figures.ts`): the first is
 * labelled "median price" (owner 2026-12-29: 「挂牌价中位 - 统一用median price」).
 * An area's Facts are in eight groups (`AREA_FACT_GROUPS`, the order the page
 * prints them); a city's and a community's have none.
 */
import type { CityDetailDTO } from './city';
import type { CommunityFact } from './community-profile';
import type { GlanceCell } from './glance';
import type { InLang } from './lang-served';
import type { PriceTrend } from './price-trend';
import type { FilmSubtitle } from './subtitles';

/** The groups of an area's Facts, in the page's order, with the heading each is printed under. */
export const AREA_FACT_GROUPS = [
  { topic: 'sides', title: 'Where to live' },
  { topic: 'homes', title: 'Homes' },
  { topic: 'schools', title: 'Schools' },
  { topic: 'work', title: 'Work' },
  { topic: 'getting-about', title: 'Getting around' },
  { topic: 'costs', title: 'Costs' },
  { topic: 'weather', title: 'Weather' },
  { topic: 'life', title: 'Life' },
] as const;
export type AreaFactTopic = (typeof AREA_FACT_GROUPS)[number]['topic'];

/** As a community's: the line, its sentence, the page that says it, and its head. */
export type AreaFact = CommunityFact;

export interface AreaFactGroup {
  topic: AreaFactTopic;
  /** The two lists the ask fills; a page draws three heads from them (`factTiers`). */
  good: AreaFact[];
  watch: AreaFact[];
}

/** One part of the area, as research divides it: its name, what it is known for, its cities. */
export interface AreaPart {
  name: string;
  knownFor: string;
  /**
   * `slug` only where the city has a page of its own on Percho; `mid` is that
   * city's middle sale, the figure on its card (phase1551).
   */
  cities: Array<{ name: string; slug?: string; mid?: number }>;
  /**
   * The cover of the first of its cities that has one (phase1551). Read, with
   * `slug` and `mid` above, by an app from before `cards`.
   */
  photo?: string;
  /**
   * The cities whose card can be opened from here, in the row's order
   * (phase1579): the named ones that have a film or a basic card, then every
   * other filmed city of the area that lies in this part.
   */
  cards?: AreaCityCard[];
}

/** A city in the row under its part of the area: a photograph, a name, a price. */
export interface AreaCityCard {
  slug: string;
  name: string;
  /** Its film's first photograph, or its basic card's cover, square. */
  photo?: string;
  /** The median price as its card prints it: "$725K". */
  price?: string;
}

/**
 * Work in a metro area, for the page's Work section (phase1551; owner
 * 2026-12-30). Payroll jobs and the unemployment rate are the Bureau of Labor
 * Statistics' for the area's newest month; the centres are named by the
 * area's own Facts. Kept in `page_data.work`.
 */
export interface AreaWork {
  /** Payroll jobs outside farming. */
  jobs: number;
  /** Their change in a year, in percent: 0.9 */
  change?: number;
  /** The unemployment rate, in percent: 3.6 */
  unemployment?: number;
  /** "November 2026" */
  month: string;
  /** Jobs by field, the largest first. */
  fields: Array<{ name: string; jobs: number }>;
  /** Where the jobs are, by name: "Perimeter Center". */
  centres?: string[];
  /** "U.S. Bureau of Labor Statistics" */
  source: string;
}

/**
 * What living in a metro area is taxed and insured at (phase1553): the rows
 * two areas are weighed by, side by side. Each with who says it, for the same
 * year and by the same study for every area, so that they can stand beside
 * each other. Kept in `page_data.costs` (`pnpm area:costs`).
 */
export interface AreaCosts {
  /** The state's rate on wages, in percent, its top one where it has several; 0 where it has none. */
  incomeTax?: { rate: number; source: string };
  /** What owners pay a year, in percent of what their homes are worth: 0.79 */
  propertyTax?: { rate: number; source: string };
  /** An average year of insuring a home, in dollars. */
  insurance?: { usd: number; source: string };
}

/**
 * What the page opens from the card's figures (phase1467): each one step
 * finer than the figure, from the figure's own source and read by code for
 * every area the same way — none of it is in the area's Facts. Each part is
 * absent when its source had nothing; `source` is who says it, as a reader is
 * told ("Realtor.com, November 2026").
 */
export interface AreaFigureDetail {
  /**
   * The median listing price of each county of the area, in dollars, dearest
   * first — behind "median price". A county with too few listings for a
   * figure is not in it.
   */
  priceByCounty?: { rows: Array<{ name: string; value: number }>; source: string };
  /**
   * The mean travel time to work of the people living in each county, in
   * minutes to a tenth, longest first — behind "avg commute". Only the
   * counties the yearly survey covers (65,000 people or more).
   */
  commuteByCounty?: { rows: Array<{ name: string; minutes: number }>; source: string };
  /**
   * The twelve months at the area's main airport, January (`month` 1) first:
   * the normal high and low in °F and the days with rain or snow — behind
   * "days at 90°F" and "wet days a year". Always twelve rows.
   */
  months?: {
    rows: Array<{ month: number; high: number; low: number; wetDays: number }>;
    source: string;
  };
}

export interface AreaCrime {
  year: number;
  rates: number[];
  /** The area's cities with a page on Percho, those without a figure too. */
  cities: number;
  /** "Georgia" */
  against: string;
  stateRate: number;
  usRate: number;
}

export interface AreaDetailDTO {
  /**
   * The `metro_areas` row (phase1467) — what a review of the area and a
   * "Something wrong on this page?" are filed under. Optional only for a
   * build reading an answer cached from before it.
   */
  id?: string;
  slug: string;
  name: string;
  /** The state of its core city ("GA"). */
  state: string;
  /** The feed's id for this area ("area:greater-atlanta-ga") — what a save is keyed on. */
  geoUnitId: string;
  videoUrl?: string;
  posterUrl?: string;
  tourSegments: Array<{ name: string; endFraction: number }>;
  subtitles?: FilmSubtitle[];
  frameCredits?: FilmSubtitle[];
  /** The page's lines and its film's subtitles in the language asked for (phase1593). */
  inLang?: InLang;
  /** The card's four figures, with who says each. */
  figures: Array<GlanceCell & { source: string }>;
  /** Only the groups that have a fact. */
  facts: AreaFactGroup[];
  parts: AreaPart[];
  /**
   * The slugs of the area's cities that have a page on Percho, nearest its
   * centre first (phase1523) — every one in the area's counties, not only the
   * ones its parts name. What "Browse cities" deals, and the feed card's
   * "Cities" (its unit carries the same list). Absent when there is none.
   */
  citySlugs?: string[];
  // ── As a city's page has them (phase1467; owner 2026-12-29: 「都做」). Each
  // is absent when there is nothing real to send. ──
  /** What each figure opens. Absent until the area's figures are fetched again. */
  detail?: AreaFigureDetail;
  work?: AreaWork;
  /**
   * The film's photographs as stills, in film order — the other half of the
   * hero's Video / Photos switch, in the city page's shape. Absent when there
   * are none.
   */
  photos?: CityDetailDTO['photos'];
  /** The area's centre, for the page's Map button. Absent for an area without one. */
  center?: { lat: number; lng: number };
  /**
   * Places to go on from the page, in the shape of a city's `links`: the
   * area's regional planning body, and the official sites its Facts are from
   * (a transit agency, the state's revenue or schools department). Absent
   * when the area has none.
   */
  links?: CityDetailDTO['links'];
  /**
   * Approved reviews of the area, in the shape of a city's. Absent until one
   * is approved. Written from the app as a city's is: a row of
   * `community_reviews` with `metro_area_id` set to `id`.
   */
  reviews?: CityDetailDTO['reviews'];
  /**
   * Violent crime across the area's cities (phase1568): each city's own rate
   * for each 100,000 residents, lowest first, with the state's and the
   * country's. No total for the area and no city's name: the page draws a dot
   * a city and names neither the highest nor the lowest (owner 2026-12-30).
   */
  crime?: AreaCrime;
  /** Taxes and insurance (phase1553): read by the side-by-side, and the tax by the page's calculator. */
  costs?: AreaCosts;
  /** What homes in the area have cost month by month, the country's beside it (phase1596). */
  priceTrend?: PriceTrend;
}
