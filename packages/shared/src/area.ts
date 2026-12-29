/**
 * A metro area, as the apps read it (phase1461).
 *
 * Two wire shapes, types only:
 *
 *   - its CARD in the feed: a geo unit of level "area" (`apps/mobile/lib/feed/
 *     geo-unit.ts`), sent in the feed pool's `areas` field — a field of its
 *     own, so that a build from before it reads none of them. Such a unit has
 *     `areaSlug` and never `citySlug`: nothing that opens a city's page, its
 *     places or its share link is offered an area.
 *   - its PAGE: `GET /api/mobile/area/<slug>`, `AreaDetailDTO` below.
 *
 * The card's four figures are the same for every area and come from national
 * sources by code (`apps/web/lib/cities/area-figures.ts`): the first is
 * labelled "median price" (owner 2026-12-29: 「挂牌价中位 - 统一用median price」).
 * An area's Facts are in eight groups (`AREA_FACT_GROUPS`, the order the page
 * prints them); a city's and a community's have none.
 */
import type { GlanceCell } from './glance';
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

export interface AreaFact {
  line: string;
  why: string;
  /** The page that says it. */
  source: string;
}

export interface AreaFactGroup {
  topic: AreaFactTopic;
  /** Good to know. */
  good: AreaFact[];
  /** Trade-offs. */
  watch: AreaFact[];
}

/** One part of the area, as research divides it: its name, what it is known for, its cities. */
export interface AreaPart {
  name: string;
  knownFor: string;
  /** `slug` only where the city has a page of its own on Percho. */
  cities: Array<{ name: string; slug?: string }>;
}

export interface AreaDetailDTO {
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
  /** The card's four figures, with who says each. */
  figures: Array<GlanceCell & { source: string }>;
  /** Only the groups that have a fact. */
  facts: AreaFactGroup[];
  parts: AreaPart[];
}
