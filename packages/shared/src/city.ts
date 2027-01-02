/**
 * A city, as the apps read it (phase327) — the wire shape of
 * `GET /api/mobile/city/<slug>`.
 *
 * Types only. The server builds it in `apps/web/lib/cities/detail.ts` from
 * `cities.profile`, whose own shape is the zod schema in
 * `apps/web/lib/zod/city-profile.ts`; that file checks at compile time that a
 * stored profile still fits `CityFundamentals`, so the two cannot drift.
 *
 * A city is not a community with a bigger boundary. Its page answers "what is
 * this place as a whole" — rankings, how it compares, where it came from, how
 * fast it grew, its schools, getting around, what is planned — and every figure
 * names its source.
 *
 * CRIME: one field, `crime`, and no more than it carries (phase385). It was
 * kept off the page entirely (owner 2026-11-15: "安全数据先不放"; `lenses.ts`
 * records the fair-housing reason) until his ruling of 2026-11-24: "只看暴力
 * 犯罪 只定性 上链接 不显示具体数量". So: violent crime only; said in words
 * against the state's rate; the source linked; NO count or rate on the wire;
 * one figure for the whole city, never per community, never a map shading.
 * Widening any of that needs him.
 *
 * Safety on the page is `hazards` (phase384): how exposed the place is to
 * natural hazards, by FEMA's National Risk Index. It was the hospital, fire
 * station and police station nearest the centre (phase371–383) until the
 * owner pointed out that every city has those (2026-11-24: "哪个城市没有警察局
 * … 放综合安全评分 以及flood等自然因素 不要放些公共设施"). The two are shown
 * side by side, not blended into one score — no weighting of crime against
 * floods has a basis. Neither is part of the stored, researched profile.
 */

import type { CommunityFacts } from './community-profile';
import type { InLang } from './lang-served';
import type { PriceTrend } from './price-trend';
import type { ReviewDimension } from './review-dimensions';
import type { FilmSubtitle } from './subtitles';

/** How a city's violent-crime rate stands against its state's. */
export type CrimeLevel = 'Well below' | 'Below' | 'Near' | 'Above' | 'Well above';

export interface CitySource {
  name: string;
  year?: string;
  url?: string;
}

export interface CityFundamentals {
  /** One line for the card face. */
  tagline: string;
  /** The page's opening paragraph. */
  summary: string;
  /** "33 mi northeast of downtown Atlanta" */
  locationNote: string;
  /** Only where a named publisher made the ranking. */
  rankings: Array<{
    /** "#1" */
    rank: string;
    /** "in Georgia" */
    scope: string;
    title: string;
    detail: string;
    source: CitySource;
  }>;
  stats: Array<{ label: string; value: string; note?: string }>;
  compare: {
    /** What the city is measured against: "Georgia". */
    against: string;
    rows: Array<{
      label: string;
      city: { value: number; display: string };
      state: { value: number; display: string };
      /** "1.3× the state" */
      takeaway: string;
    }>;
    source: CitySource;
  };
  history: Array<{ year: string; short?: string; text: string }>;
  growth: {
    series: Array<{ label: string; value: number }>;
    takeaway: string;
    source: CitySource;
  };
  education: {
    /** Named schools at every level, each ranking with its publisher. */
    schools: Array<{
      level: 'elementary' | 'middle' | 'high' | 'college';
      name: string;
      rank?: string;
      scope?: string;
      detail: string;
      source: CitySource;
      /** The school's own website (phase383) — added at read time, not stored. */
      site?: string;
    }>;
    measure: string;
    rows: Array<{ label: string; pct: number; display: string; baseline?: boolean }>;
    note: string;
  };
  gettingAround: Array<{
    label: string;
    value: string;
    /** Both the same figure since phase1682: the drive on open roads (`lib/cities/city-drives.ts`). */
    minutes?: { min: number; max: number };
  }>;
  planning: Array<{ title: string; text: string }>;
  sources: CitySource[];
}

/**
 * Work in a city, for the page's Work section (phase1551; owner 2026-12-30:
 * 「在都会区和城市里应该有一个关于工作的 section」). Three things from three
 * places, each absent where its source has nothing: what the people who LIVE
 * here do (Census), the jobs that ARE here and who the largest employers are
 * (the city's own report, as its Facts told it). Kept in `page_data.work`.
 */
export interface CityWork {
  residents?: {
    /** Share of workers who work from home, 0–100, here and in the state. */
    home: number;
    stateHome: number;
    /** "Georgia" */
    against: string;
    /** The fields most residents work in, largest first; shares 0–100. */
    fields: Array<{ name: string; pct: number }>;
    /** "U.S. Census Bureau, ACS 2020–2024" */
    source: string;
  };
  /** Jobs located in the city. `source`: "U.S. Census Bureau, LEHD"; without one, a page on the web. */
  jobs?: { count: number; year?: number; source?: string };
  /** The largest employers by head count, largest first. */
  employers?: { rows: Array<{ name: string; people: number }>; year?: number };
}

/** Who made the photographs the city's film is cut from. */
export interface CityFilmCredits {
  /** Google Maps contributors, by display name. */
  google: string[];
  /** Wikimedia Commons files: a CC BY licence asks for all three. */
  commons: Array<{ author: string; licence: string; url: string }>;
}

export interface CityDetailDTO extends CityFundamentals {
  /** The `cities` row — what a review of the city is filed under. */
  id: string;
  /**
   * The middle of the homes sold under the city's name in two years of FMLS
   * sales (phase1101) — the city's card prints it as "median price", and
   * so does its Cost sheet. Absent for a city FMLS has too few sales for.
   */
  price?: { mid: number; sales: number };
  slug: string;
  name: string;
  state: string;
  county?: string;
  /** The metro area it is in, where that has a page, and its photograph (phase1612). */
  area?: { slug: string; name: string; photo?: string };
  /** The feed's id for this city ("city:suwanee-ga") — what a save is keyed on. */
  geoUnitId?: string;
  /** HLS manifest of the city's film. Absent until one is assembled. */
  videoUrl?: string;
  posterUrl?: string;
  /**
   * The film's places in play order, each with its chapter as `bucket` — the
   * city page's hero groups them into the community page's chip strip.
   */
  tourSegments: Array<{
    name: string;
    endFraction: number;
    bucket?: string;
    /** The city's own name for its `signature` chapter. */
    bucketLabel?: string;
  }>;
  /**
   * The film without its end card, and its own segments (phase714) — what the
   * page plays when the city's film ends on the page after it, as a
   * community's does. Absent everywhere else.
   */
  bodyVideoUrl?: string;
  bodyTourSegments?: CityDetailDTO['tourSegments'];
  /** The film's subtitles (phase990) — the same on its body cut; absent when it has none. */
  subtitles?: FilmSubtitle[];
  /** Who took each Google photo the film shows, credited on the frame (phase1067). */
  frameCredits?: FilmSubtitle[];
  /** The page's lines and its film's subtitles in the language asked for (phase1593). */
  inLang?: InLang;
  /**
   * The film's photos as stills, in film order (phase574) — the other half of
   * the hero's Video / Photos switch. The community page's shape
   * (`apps/web/lib/communities/photos.ts`). Absent when there are none.
   */
  photos?: Array<{
    id: string;
    url: string;
    thumbUrl: string;
    name: string;
    distance?: string;
    credit?: string;
    width?: number;
    height?: number;
    /** What it shows, most of all first: `CityPhotoKind` (phase1553). */
    shows?: string[];
  }>;
  credits: CityFilmCredits;
  /**
   * Natural-hazard exposure, never crime (see the header): the FEMA rating
   * most of the census tracts within `miles` of the centre carry — the
   * composite, then each rated hazard, highest first. Ratings are FEMA's own
   * words ("Relatively Low"), against every tract in the country.
   *
   * A field of its own, not `safety`: builds that read `safety.rows` as
   * places with distances simply draw no Safety tile.
   */
  hazards?: {
    overall: string;
    tracts: number;
    miles: number;
    /** FEMA's release, "December 2025". */
    version: string;
    rows: Array<{ label: string; rating: string }>;
  };
  /**
   * Violent crime reported to the city's own police department in `year`, per
   * resident, against the state's rate — in words only (see the header). Absent
   * for a city with no department of its own or no full year of figures.
   */
  /**
   * The city's Facts as a community's page has them (phase1386): what a mover would learn only after six months there,
   * each with the page that says it. Read from `city_facts` as the page is
   * asked for; absent for a city not asked yet or with nothing found.
   */
  facts?: CommunityFacts;
  crime?: {
    violent: CrimeLevel;
    /** "Georgia" */
    against: string;
    year: number;
    /** "Duluth Police Department" */
    agency: string;
    source: CitySource;
  };
  /**
   * Violent crime for each 100,000 residents in the last full year, as the
   * city's own police department reported it to the FBI, with the state's
   * figure and the country's beside it (phase1398). Owner 2026-12-28: the
   * figure itself, on the Safety tile of every city with a department of its
   * own and 10,000 residents or more, the same way for each — and no word of
   * Percho's for whether it is high or low (it takes back 「只定性 … 不显示
   * 具体数量」 of 2026-11-24, which `crime` above still serves to the app as
   * it was before this). One figure for the whole city, never a part of it.
   */
  violentCrime?: {
    rate: number;
    stateRate: number;
    usRate?: number;
    /** "Georgia" */
    against: string;
    year: number;
    /** "Duluth Police Department" */
    agency: string;
    source: CitySource;
    /** A city with no police of its own shows its county's, by its name (phase1686). */
    level?: 'city' | 'county';
    /** "DeKalb County" */
    place?: string;
  };
  /**
   * Everyday places around the city's centre, by kind — groceries, a
   * warehouse club, a pharmacy, a park, a library, a hospital — nearest first, straight-
   * line miles (phase383; owner 2026-11-24: "convenient 不只是距离downtown和
   * 机场的距离 要生活上的方便"). From OpenStreetMap.
   */
  everyday?: Array<{
    kind: string;
    places: Array<{ name: string; miles: number; site?: string }>;
  }>;
  /** Approved reviews of the city (phase372). Absent until one is approved. */
  reviews?: {
    count: number;
    avgRating: number;
    dimensionAvgs: Partial<Record<ReviewDimension, number>>;
    items: Array<{
      id: string;
      rating: number;
      dimensions: Partial<Record<ReviewDimension, number>>;
      body: string;
      date: string;
    }>;
  };
  /** A published forecast for the city's county (phase373). */
  forecast?: {
    /** "Forsyth County" */
    area: string;
    year: number;
    value: number;
    baseYear: number;
    baseValue: number;
    /** "+79% from 2020" */
    takeaway: string;
    source: CitySource;
  };
  /**
   * What a month of owning the typical home in the city costs before the
   * mortgage — the block the city's community pages carry
   * (`CommunityProfile.homeValue.holding`), so the two always agree.
   */
  holding?: {
    display: string;
    basis: string;
    rows: Array<{ label: string; usd: number; note?: string }>;
  };
  /**
   * What the city's county taxes a home at, in percent of its value: the
   * Census Bureau's tax paid over its home value (phase1682). What a month is
   * priced with; absent where no rate is kept.
   */
  propertyTaxPct?: number;
  /** Places to go on from the page, each under a heading. */
  links?: Array<{ label: string; url: string; group?: string }>;
  /**
   * The middle sale of each city of the same metro area, lowest first, this
   * city among them (phase1551): where its price stands, on the page's Price
   * section. The figures are the cards' own (`city_home_facts`). Absent with
   * fewer than five, or where the city has no figure of its own.
   */
  peers?: { area: string; cities: Array<{ name: string; mid: number }> };
  /** What homes in the city have cost month by month, its metro area's beside it (phase1596). */
  priceTrend?: PriceTrend;
  /**
   * The city's communities that have a film (phase1551): how many, and the
   * ones the page's Communities section shows — cover, name, the card's price.
   */
  communities?: {
    count: number;
    rows: Array<{ slug: string; name: string; photo: string; mid?: number }>;
  };
  /**
   * Communities of a city with no film that have none either, the most homes
   * sold first: they follow the filmed ones in its row (phase1686).
   */
  moreCommunities?: Array<{ slug: string; name: string; photo: string; mid?: number }>;
  work?: CityWork;
  /**
   * Every scored public school in and around the city, best standing first
   * within each level (phase372). `share` is the community page's "Top N%"
   * among Georgia's schools at that level; `miles` is from the city's centre.
   * The researched `education.schools` are the few a publisher ranked.
   */
  allSchools?: Array<{
    name: string;
    level: 'elementary' | 'middle' | 'high';
    share: number;
    miles?: number;
    /** The school's own website (phase383). */
    site?: string;
  }>;
}
