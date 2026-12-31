/**
 * The public site's fixed words and choices (phase812) — what a brand decision
 * changes in one place: the line and the tours the pages open on.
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
/**
 * Where that tour starts while it is silent, in seconds: its second scene, the
 * one of the store's first picture and of the app screen it plays in (phase1626).
 * Look again when Windward's tour is cut again.
 */
export const HERO_FROM = 6.8;
export const SAMPLE_TOURS = ['harbour-point', 'inman-park', 'vickery'] as const;
export const SAMPLE_CITY_TOUR = 'suwanee-ga';
/** Owner 2026-12-09: 「Builder demo用waterside」 — a builder's own community (The Providence Group). */
export const BUILDER_HERO_TOUR = 'waterside-norcross';

export const HELLO_EMAIL = 'hello@percho.co';
