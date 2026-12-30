/**
 * The public site's fixed words and choices (phase812) — what a brand decision
 * changes in one place: the line, the tours the pages open on, the sources the
 * facts are credited to.
 */

/** Owner, 2026-12-08: 「live there before move there」. */
export const VISION = 'Live there before you move there.';

export const SITE_DESCRIPTION =
  'Short video tours of neighborhoods around Atlanta, with the schools, the drive, the prices and everything nearby.';

/**
 * The tours the site shows, named by slug and chosen by eye. They are samples
 * (owner, 2026-12-08: 「就是打个样 然后让人下载app去看 这样每次有新的内容也不用
 * 一直更新这个页面」): the site does not list what Percho covers — the app
 * does. The Agents page counts it (owner, 2026-12-29), by reading (`figures.ts`). A sample whose tour is withdrawn is replaced by another
 * (`pickTours`), never left blank.
 */
export const HERO_TOUR = 'windward';
export const SAMPLE_TOURS = ['vickery', 'harvest-park', 'sugarloaf-country-club'] as const;
export const SAMPLE_CITY_TOUR = 'suwanee-ga';
/** Owner 2026-12-09: 「Builder demo用waterside」 — a builder's own community (The Providence Group). */
export const BUILDER_HERO_TOUR = 'waterside-norcross';

/**
 * Where the app's figures come from. Each line was checked against the
 * importer that reads it (`scripts/admin/import-ga-schools.ts`,
 * `import-community-safety.ts`, `import-community-highway.ts`); change a
 * source there and this says something untrue.
 */
export const FACT_SOURCES = [
  {
    fact: 'Schools',
    source:
      "Georgia Milestones results, published by the Governor's Office of Student Achievement.",
  },
  { fact: 'Flood zone', source: "FEMA's National Flood Hazard Layer, read at the neighborhood." },
  {
    fact: 'Hospital, fire station, the drive',
    source: 'OpenStreetMap: the nearest of each, and the drive to the highway.',
  },
  { fact: 'Home prices', source: 'Recent sales and asking prices from the local MLS.' },
] as const;

export const HELLO_EMAIL = 'hello@percho.co';
