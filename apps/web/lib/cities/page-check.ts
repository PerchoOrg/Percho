/**
 * Is a city's page after the film whole — its Tools and its highlights
 * (phase964)?
 *
 * Woodstock went on show with no Redfin, Trulia or Homes.com (no
 * `REDFIN_CITIES` row), as Atlanta had the day before; Milton's page has a
 * place with no sentence. Owner 2026-12-12: 「检查之前城市的tools 和highlights
 * 以及管线 保证以后上线的同时这部分也要完成」. `film:review live --city` reads
 * this before a city's film goes on show (Tools, limits) and after (the
 * places, which follow the film on show). PURE.
 */

/** The Tools every city's page carries; the rest are the city's own sites. */
export const CITY_TOOLS = [
  'Redfin',
  'Trulia',
  'Homes.com',
  'Homes on Zillow',
  'Property records',
  'GreatSchools',
  'School district',
  'Nextdoor',
  'Niche reviews',
  'Crime map',
  'FEMA flood map',
] as const;

/** A kind with fewer places than this reads thin; the page shows up to six. */
export const THIN_KIND = 4;

export interface PlaceForCheck {
  name: string;
  photoUrl?: string | null;
  summary?: string | null;
  /** Its sentence was asked for and there was nothing worth saying (phase1344). */
  nothingToSay?: boolean;
}

/** The Tools a city's links lack. PURE. */
export function missingTools(links: ReadonlyArray<{ label: string }>): string[] {
  const have = new Set(links.map((l) => l.label));
  return CITY_TOOLS.filter((t) => !have.has(t));
}

/**
 * What the page after the film lacks. `blocking` keeps a film off show (or,
 * after, says the page is not done); `notes` are told, not held. PURE.
 */
export function cityPageGaps(page: {
  links: ReadonlyArray<{ label: string }>;
  hasLimits: boolean;
  kinds?: ReadonlyArray<{ label: string; places: ReadonlyArray<PlaceForCheck> }>;
}): { blocking: string[]; notes: string[] } {
  const blocking: string[] = [];
  const notes: string[] = [];
  const tools = missingTools(page.links);
  if (tools.length) blocking.push(`Tools lack ${tools.join(', ')}`);
  if (!page.hasLimits)
    blocking.push('no city limits stored (pnpm city:around <slug> --limits <file>)');
  if (page.kinds) {
    const places = page.kinds.flatMap((k) => k.places);
    if (places.length === 0) blocking.push('no highlights');
    const noPhoto = places.filter((p) => !p.photoUrl).map((p) => p.name);
    const silent = places.filter((p) => !p.summary?.trim());
    const noNote = silent.filter((p) => !p.nothingToSay).map((p) => p.name);
    const nothing = silent.filter((p) => p.nothingToSay).map((p) => p.name);
    if (noPhoto.length) blocking.push(`highlights without a photo: ${noPhoto.join(', ')}`);
    if (noNote.length) blocking.push(`highlights without a sentence: ${noNote.join(', ')}`);
    // An empty sentence is an answer (phase1344), told and not held: until
    // phase1430 it kept Kennesaw's board from ending with its film on show.
    if (nothing.length) notes.push(`nothing worth saying of: ${nothing.join(', ')}`);
    const thin = page.kinds.filter((k) => k.places.length < THIN_KIND);
    if (thin.length)
      notes.push(`thin kinds: ${thin.map((k) => `${k.label} ${k.places.length}`).join(', ')}`);
  }
  return { blocking, notes };
}
