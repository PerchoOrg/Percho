import type { AreaCrime } from '@percho/shared/area';
import type { CityDetailDTO, CrimeLevel } from '@percho/shared/city';
import { type FoundLinks, countyPages } from '../communities/found-links';
import { CITY_DISTRICTS, CITY_SITES, REDFIN_CITIES, placeKey } from '../communities/local-links';
/**
 * What the city page adds to a stored profile at read time (phase371): the
 * Resources links and the safety block (natural hazards since phase384). Neither is researched copy — the links
 * follow from the city's name, county and point, and the hazard ratings from
 * `city-hazards.json` — so neither is stored in `cities.profile`. Since phase383
 * also the everyday places around the centre and the schools' own websites,
 * from `city-places.json` (both files: `import-community-safety.ts --cities`).
 *
 * Pure, so the page's links can be tested without a database.
 */
import { AREA_CITIES_LEAST } from './area-crime';
import crimeFile from './city-crime.json';
import hazardsFile from './city-hazards.json';
import placesFile from './city-places.json';
import schoolsFile from './city-schools.json';

type Links = NonNullable<CityDetailDTO['links']>;

/** The states whose cities have a page, as the sites that spell them out do. */
const STATE_NAMES: Readonly<Record<string, string>> = { GA: 'Georgia', WA: 'Washington' };
const label = (text: string) => (text.length > 18 ? `${text.slice(0, 17).trimEnd()}…` : text);

export interface CityPlace {
  name: string;
  /** Two letters; Georgia's when absent. */
  state?: string | null;
  county: string | null;
  lat: number | null;
  lng: number | null;
  /** The city's own site, as the `cities` row has it. */
  website: string | null;
}

/**
 * A city's own school district on its own page only. Atlanta's is Atlanta
 * Public Schools, not Fulton's (phase962; atlantapublicschools.us refuses a
 * script and was confirmed by search). Not in `CITY_DISTRICTS`: that is keyed
 * by a community's mailing city, and an "Atlanta" address reaches DeKalb and
 * south Fulton, which APS does not serve.
 */
const CITY_PAGE_DISTRICTS: Readonly<Record<string, string>> = {
  atlanta: 'https://www.atlantapublicschools.us/',
  // Northshore School District (phase1454), across the King–Snohomish line as
  // the city is; refuses a script (403), confirmed by search.
  'bothell, wa': 'https://www.nsd.org/',
  // The other cities around Seattle (phase1462); all but Seattle's refuse a
  // script (403), confirmed by search. Sammamish is Lake Washington's in its
  // north and Issaquah's in its south: the one with more schools in it.
  'bellevue, wa': 'https://bsd405.org/',
  'edmonds, wa': 'https://www.edmonds.wednet.edu/',
  'issaquah, wa': 'https://www.isd411.org/',
  'kirkland, wa': 'https://www.lwsd.org/',
  // Edmonds School District serves Lynnwood too (phase1464; the five new
  // districts' sites are the state's own list's, ospi.k12.wa.us).
  'lynnwood, wa': 'https://www.edmonds.wednet.edu/',
  'mercer island, wa': 'https://www.mercerislandschools.org/',
  'redmond, wa': 'https://www.lwsd.org/',
  'renton, wa': 'https://www.rentonschools.us/',
  'sammamish, wa': 'https://www.lwsd.org/',
  'seattle, wa': 'https://www.seattleschools.org/',
  'shoreline, wa': 'https://www.shorelineschools.org/',
  'woodinville, wa': 'https://www.nsd.org/',
  // Calhoun City Schools (phase1022.14).
  calhoun: 'https://www.calhounschools.org/',
  // Carrollton City Schools (phase1485); a "Carrollton" address outside the city
  // is Carroll County's. Refuses a script (403), confirmed by search.
  carrollton: 'https://www.carrolltoncityschools.net/',
  // City school systems of wave 3 (phase1022.12); both refuse a script (403),
  // confirmed by search.
  cartersville: 'https://www.cartersvilleschools.org/',
  // The city runs its own schools (City Schools of Decatur); a "Decatur"
  // address outside the city is DeKalb County's (phase1022.6).
  decatur: 'https://www.csdecatur.net/',
  // Gainesville City Schools; "Gainesville" addresses outside the city are
  // Hall County's (phase1022.7).
  gainesville: 'https://www.gcssk12.net/',
  jefferson: 'https://www.jeffcityschools.org/',
  // The city runs its own schools; most "Marietta" addresses outside it are
  // Cobb County's, so this is the city page's only, not a community's.
  marietta: 'https://www.marietta-city.org/',
  // Rome City Schools (phase1022.14).
  rome: 'https://www.rcs.rome.ga.us/',
};

/**
 * The same sites a community's page links to (`profile-build.ts`), addressed
 * to the city: its own site and its county's, the homes sites by city, the
 * district, the two safety maps, and where people talk about it. `found` is
 * what the pipeline looked up where the tables have no row (`found-links.ts`).
 */
export function cityLinks(c: CityPlace, found: FoundLinks = {}): Links {
  const links: Links = [];
  const q = encodeURIComponent;
  const st = c.state ?? 'GA';
  const stateName = STATE_NAMES[st] ?? st;
  const cityKey = placeKey(c.name, st);
  const county = countyPages(placeKey(c.county, st), found.county);
  const site = c.website?.startsWith('https://')
    ? c.website
    : (CITY_SITES[cityKey] ?? found.city?.site);
  if (site) {
    const full = `City of ${c.name}`;
    links.push({ group: 'City', label: full.length <= 18 ? full : label(c.name), url: site });
  }
  if (county?.site && c.county)
    links.push({ group: 'City', label: label(`${c.county} County`), url: county.site });
  links.push({
    group: 'City',
    label: 'Wikipedia',
    url: `https://en.wikipedia.org/wiki/${q(`${c.name.trim().replace(/\s+/g, '_')},_${stateName}`)}`,
  });
  links.push({
    group: 'City',
    label: 'Google Maps',
    url: `https://www.google.com/maps/search/?api=1&query=${q(`${c.name}, ${st}`)}`,
  });
  if (c.lat !== null && c.lng !== null)
    links.push({
      group: 'City',
      label: 'Walk Score',
      url: `https://www.walkscore.com/score/loc/lat=${c.lat}/lng=${c.lng}`,
    });

  links.push({
    group: 'Homes',
    label: 'Homes on Zillow',
    url: `https://www.zillow.com/homes/${c.name.trim().replace(/\s+/g, '-')}-${st}_rb/`,
  });
  const redfin = REDFIN_CITIES[cityKey] ?? found.city?.redfin;
  if (redfin) {
    links.push({ group: 'Homes', label: 'Redfin', url: redfin });
    links.push({
      group: 'Homes',
      label: 'Trulia',
      url: `https://www.trulia.com/${st}/${c.name.trim().replace(/\s+/g, '_')}/`,
    });
    links.push({
      group: 'Homes',
      label: 'Homes.com',
      url: `https://www.homes.com/${c.name.trim().toLowerCase().replace(/\s+/g, '-')}-${st.toLowerCase()}/`,
    });
  }
  if (county?.assessor)
    links.push({ group: 'Homes', label: 'Property records', url: county.assessor });

  const district =
    CITY_PAGE_DISTRICTS[cityKey] ??
    CITY_DISTRICTS[cityKey] ??
    found.city?.district ??
    county?.district;
  const slug = c.name.trim().toLowerCase().replace(/\s+/g, '-');
  // The sites a community's Tools lead its Schools and Community groups with
  // (owner 2026-12-05, on Avensong: 「schools 里为啥没有great schools」, 「community
  // 里为啥没有nextdoor」) — a city's had neither (phase714).
  links.push({
    group: 'Schools',
    label: 'GreatSchools',
    url: `https://www.greatschools.org/${stateName.toLowerCase().replace(/\s+/g, '-')}/${slug}/`,
  });
  if (district) links.push({ group: 'Schools', label: 'School district', url: district });

  // Crime figures are not on the page; the agencies' own map is one tap away.
  links.push({
    group: 'Safety',
    label: 'Crime map',
    url: `https://communitycrimemap.com/?address=${q(`${c.name}, ${st}`)}`,
  });
  links.push({
    group: 'Safety',
    label: 'FEMA Risk Index',
    url: 'https://hazards.fema.gov/nri/map',
  });
  if (c.lat !== null && c.lng !== null)
    links.push({
      group: 'Safety',
      label: 'FEMA flood map',
      url: `https://hazards-fema.maps.arcgis.com/apps/webappviewer/index.html?id=8b0adb51996444d4879338b5529aa9cd&center=${c.lng},${c.lat}&level=13`,
    });

  // What residents wrote about living there (owner 2026-11-22: "resources可以
  // 加一些评论文章"). Niche addresses a place as <city>-<county>-<state>.
  links.push({
    group: 'Community',
    label: 'Nextdoor',
    url: `https://nextdoor.com/city/${slug}--${st.toLowerCase()}/`,
  });
  if (c.county)
    links.push({
      group: 'Community',
      label: 'Niche reviews',
      url: `https://www.niche.com/places-to-live/${`${c.name} ${c.county}`.trim().toLowerCase().replace(/\s+/g, '-')}-${st.toLowerCase()}/`,
    });
  links.push({
    group: 'Community',
    label: 'Reddit',
    url: `https://www.reddit.com/search/?q=${q(`"${c.name}" ${stateName}`)}`,
  });
  links.push({
    group: 'Community',
    label: 'YouTube',
    url: `https://www.youtube.com/results?search_query=${q(`${c.name} ${st}`)}`,
  });
  return links;
}

/**
 * A city's computed page facts on its own row (`cities.page_data`, phase863),
 * written by the pipeline's `page` step. Read first; the JSON files below
 * stand for the cities computed before the step existed.
 */
export interface CityPageData {
  schools?: NonNullable<CityDetailDTO['allSchools']>;
  hazards?: NonNullable<CityDetailDTO['hazards']>;
  places?: {
    everyday: NonNullable<CityDetailDTO['everyday']>;
    schoolSites: Record<string, string>;
  };
  as_of?: string;
}

const pageOf = (pageData: unknown) => (pageData ?? {}) as CityPageData;

const HAZARDS = hazardsFile as {
  cities: Record<string, NonNullable<CityDetailDTO['hazards']>>;
};

/**
 * How exposed the city is to natural hazards (`packages/shared/src/city.ts`):
 * FEMA's National Risk Index ratings for the tracts around its centre, as
 * `import-community-safety.ts --cities` found them. Nothing about crime.
 */
export function cityHazards(
  slug: string,
  pageData?: unknown,
): CityDetailDTO['hazards'] | undefined {
  return pageOf(pageData).hazards ?? HAZARDS.cities[slug];
}

interface CrimeFigure {
  agency: string;
  year: number;
  violentPer100k: number;
  statePer100k: number;
  usPer100k?: number;
  /** The state it stands beside, where it is not the file's own. */
  against?: string;
}

const CRIME: {
  against: string;
  cities: Record<string, CrimeFigure>;
  /** A county's own force, by "forsyth-ga": what it serves outside the cities that have one. */
  counties?: Record<string, CrimeFigure>;
} = crimeFile;

/**
 * The four cities whose page said violent crime in a word before the figure
 * itself was shown (phase385 to phase1398). The app as it was then draws
 * `crime` and knows nothing of `violentCrime`: it keeps the word for these
 * four, and is sent no word for a city added since — "Above" was never to be
 * Percho's to say of a city. To go when no phone runs that app.
 */
const SAID_IN_A_WORD = new Set(['alpharetta-ga', 'duluth-ga', 'johns-creek-ga', 'suwanee-ga']);

/**
 * A rate against the state's, in words. Half the state's rate or less is
 * "Well below"; within a tenth of it is "Near"; half as much again is "Well
 * above". The bands are wide on purpose: a city of 30,000 moves by tens per
 * 100,000 from one year to the next.
 */
export function crimeLevel(rate: number, stateRate: number): CrimeLevel {
  const ratio = rate / stateRate;
  if (ratio <= 0.5) return 'Well below';
  if (ratio < 0.9) return 'Below';
  if (ratio <= 1.1) return 'Near';
  if (ratio < 1.5) return 'Above';
  return 'Well above';
}

/**
 * The city's violent crime against the state's rate — the words, the year,
 * who reported it and where to read it. The rates stay in `city-crime.json`:
 * the page shows no count (`packages/shared/src/city.ts`).
 */
export function cityCrime(slug: string): CityDetailDTO['crime'] | undefined {
  const c = CRIME.cities[slug];
  if (!c || !(c.statePer100k > 0) || !SAID_IN_A_WORD.has(slug)) return undefined;
  return {
    violent: crimeLevel(c.violentPer100k, c.statePer100k),
    against: c.against ?? CRIME.against,
    year: c.year,
    agency: c.agency,
    source: { name: 'FBI Crime Data Explorer', url: 'https://cde.ucr.cjis.gov/' },
  };
}

/**
 * The city's violent crime as a figure: for each 100,000 residents, with the
 * state's and the country's beside it, the year, who reported it and where to
 * read it (phase1398). `city-crime.json` holds a city only if it has a police
 * department of its own, a full year at the FBI and 10,000 residents or more
 * (`scripts/admin/import-city-crime.ts`).
 *
 * Sent to a city's page since phase1551 (owner 2026-12-30, of the Crime
 * section of the page drawn on `/demos/explore-city-area-v2`: 「放吧」). It was
 * held back from phase1401 (2026-12-28, shown it on the Safety tile:
 * 「先不做这块」) while a community's page showed it from phase1540.
 */
export function cityViolentCrime(slug: string): CityDetailDTO['violentCrime'] | undefined {
  return crimeFigure(CRIME.cities[slug]);
}

/** A county force's figure, the same way: for a community no city's police serves (phase1563). */
export function countyViolentCrime(slug: string): CityDetailDTO['violentCrime'] | undefined {
  return crimeFigure(CRIME.counties?.[slug]);
}

/**
 * A metro area's cities, each by its own police's figure (phase1568): the
 * rates without their names, lowest first. Only the cities held against the
 * same state's rate as the first are together, so the mark beside them is
 * true of every one.
 */
export function areaViolentCrime(citySlugs: readonly string[]): AreaCrime | undefined {
  const all = citySlugs.flatMap((slug) => CRIME.cities[slug] ?? []);
  const first = all[0];
  if (!first?.usPer100k) return undefined;
  const against = first.against ?? CRIME.against;
  const rates = all
    .filter((c) => (c.against ?? CRIME.against) === against)
    .map((c) => c.violentPer100k)
    .sort((a, b) => a - b);
  if (rates.length < AREA_CITIES_LEAST) return undefined;
  return {
    year: first.year,
    rates,
    cities: citySlugs.length,
    against,
    stateRate: first.statePer100k,
    usRate: first.usPer100k,
  };
}

function crimeFigure(c: CrimeFigure | undefined): CityDetailDTO['violentCrime'] | undefined {
  if (!c || !(c.statePer100k > 0)) return undefined;
  return {
    rate: c.violentPer100k,
    stateRate: c.statePer100k,
    ...(c.usPer100k ? { usRate: c.usPer100k } : {}),
    against: c.against ?? CRIME.against,
    year: c.year,
    agency: c.agency,
    source: { name: 'FBI Crime Data Explorer', url: 'https://cde.ucr.cjis.gov/' },
  };
}

const PLACES = placesFile as {
  cities: Record<
    string,
    { everyday: NonNullable<CityDetailDTO['everyday']>; schoolSites: Record<string, string> }
  >;
};

/** The everyday places around the city's centre, by kind, nearest first. */
export function cityEveryday(
  slug: string,
  pageData?: unknown,
): CityDetailDTO['everyday'] | undefined {
  const kinds = pageOf(pageData).places?.everyday ?? PLACES.cities[slug]?.everyday;
  const named = (kinds ?? [])
    .map((k) => ({
      ...k,
      places: k.places
        .filter((p) => k.kind !== 'Hospital' || !CLINICS.test(p.name))
        .map((p) => ({ ...p, name: shortName(k.kind, p.name) })),
    }))
    .filter((k) => k.places.length > 0);
  return named.length > 0 ? named : undefined;
}

/** Kaiser has no hospital in Georgia or Washington State: the map has its clinics as hospitals. */
const CLINICS = /^Kaiser Permanente\b/;

/** The phone leaves out a longer name (`NAME_MOST` in the app's `lib/city/sections.ts`). */
const NAME_MOST = 30;

/** What a long name can lose under the heading "Hospital" or "Library", in the order it is lost. */
const LOSES: Record<string, readonly (readonly [RegExp, string])[]> = {
  Hospital: [
    [/ (?:The )?(?:Medical Center|Hospital)\b/, ''],
    [/ Campus$/, ''],
    [/ - /, ', '],
  ],
  Library: [
    [/^.*\b(?:Library|GCPL)\W+(.+ (?:Branch|Library))$/, '$1'],
    [/^(.+? Branch)\b.+$/, '$1'],
    [/ (?:Memorial )?(?:Public )?Library\b(?! and )/, ''],
    [/ Branch$/, ''],
  ],
};

/**
 * A hospital's or a library's name in the length the phone draws. Left long,
 * the nearest hospital was not drawn and one 17 miles off stood alone
 * (Griffin, 2027-01-02).
 */
function shortName(kind: string, name: string): string {
  let short = name;
  for (const [what, by] of LOSES[kind] ?? []) {
    if (short.length <= NAME_MOST) break;
    short = short.replace(what, by).trim();
  }
  return short.length <= NAME_MOST ? short : name;
}

/** A school's name as the importer keys its website (`schoolKey` there). */
const schoolKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bschool\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The school's own website, when one school of that name is in reach of the city. */
export function schoolSite(slug: string, name: string, pageData?: unknown): string | undefined {
  const sites = pageOf(pageData).places?.schoolSites ?? PLACES.cities[slug]?.schoolSites;
  return sites?.[schoolKey(name)];
}

/** Publishers of figures and official pages — sources, but not something to read about the city. */
const NOT_AN_ARTICLE = /^(U\.S\. Census|Data USA|Wikipedia|City of |Drive times|U\.S\. News)/i;

/**
 * Articles about the city, from what its researched profile already cites:
 * the pieces behind its non-school rankings, then the news and features among
 * its sources. Nothing is searched for at read time and nothing is invented —
 * a city whose profile cites no article gets none.
 */
export function articleLinks(
  profile: Pick<CityDetailDTO, 'rankings' | 'sources' | 'education'>,
): Links {
  const schools = new Set(
    profile.education.schools.flatMap((s) => [
      s.name.toLowerCase(),
      `${s.name.toLowerCase()} school`,
    ]),
  );
  const out: Links = [];
  const seen = new Set<string>();
  const add = (label: string, url: string | undefined) => {
    if (!url?.startsWith('https://') || seen.has(url)) return;
    seen.add(url);
    out.push({ group: 'Articles', label, url });
  };
  for (const r of profile.rankings) {
    if (schools.has(r.title.trim().toLowerCase())) continue;
    add(`${r.source.name}: ${r.title}`, r.source.url);
  }
  for (const s of profile.sources) {
    if (!s.name.includes(' — ') || NOT_AN_ARTICLE.test(s.name)) continue;
    add(s.name, s.url);
  }
  return out.slice(0, 8);
}

const SCHOOLS = schoolsFile as {
  cities: Record<string, NonNullable<CityDetailDTO['allSchools']>>;
};

/** Every scored school in and around the city (`build-city-schools.ts`). */
export function citySchools(
  slug: string,
  pageData?: unknown,
): CityDetailDTO['allSchools'] | undefined {
  const list = pageOf(pageData).schools ?? SCHOOLS.cities[slug];
  if (!list || list.length === 0) return undefined;
  return list.map((s) => {
    const site = schoolSite(slug, s.name, pageData);
    return site ? { ...s, site } : s;
  });
}
