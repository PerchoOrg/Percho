/**
 * `ingest` step for a CITY — photos from the city's own sites (phase849).
 *
 * A community's `ingest` reads its HOA's site. A city's equivalents are its
 * government site and its visitors' site: the parks department's page for a
 * park, the tourism page for the mill or the main street. Research names them
 * (`city_site`, `visit_site`) and gives each highlight its own page
 * (`source`). The first eight cities had none of this — a person searched
 * Google and Commons place by place.
 *
 * Only OFFICIAL pages are read: the two sites research named, and any .gov
 * page (a national recreation area's page is nps.gov). A venue's or a
 * business's own site is not — owner 2026-12-09 approved the city's and the
 * tourism board's, as the community's own site is read, and those photos stay
 * inside the app like every photo without a licence.
 *
 *   each highlight's own page  →  onto that highlight's place. Research names
 *                                 one, but a model's URL is often a page that
 *                                 has moved (15 of Roswell's 17 were), so the
 *                                 sites' own links are searched for the
 *                                 highlight's name as well (`pageNaming`);
 *   the sites' pages about the city (parks, history, things to do)
 *                              →  onto the city's general views
 *
 * Every image lands `pending` with `source: 'city_site'` and the page it came
 * from, and goes through `tag` like every other photo.
 */
import { highlightsOf } from '@/lib/cities/highlights';
import { type PageImage, collectPagePhotos, fetchPageHtml } from '../ingest-page-photos';
import { sameImage } from '../same-image';
import { sameOriginPageLinks } from '../site-map';
import {
  cityOfRun,
  cityViewsPlaceId,
  ensureCityPlace,
  heldHashes,
  poiIdOf,
  storePhoto,
} from './city-places';
import { type RunRow, type TourDb, saveStep } from './shared';

/** The largest of a page's photos — the tagger is the filter. */
const PHOTOS_PER_PAGE = 8;
/** Pages about the city read from each official site, besides the highlights' own. */
const CITY_PAGES_PER_SITE = 6;
const ABOUT_THE_CITY =
  /park|trail|river|greenway|visit|things-to-do|explore|attraction|histor|downtown|district|arts|outdoor/i;
/** A meeting, a form or an unfilled template is not a page about the city. */
const NOT_ABOUT = /calendar|meeting|agenda|register|permit|parking|login|%7B/i;

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * The page among a site's links that is about a place: its address carries
 * the place's name ("/listing/bulloch-hall/3096/"), with or without the
 * city's name in front. The shortest such address, or null. PURE.
 */
export function pageNaming(place: string, city: string, links: readonly string[]): string | null {
  const full = slugOf(place);
  const bare = full.replace(new RegExp(`^${slugOf(city)}-`), '');
  // One word ("park", "museum") names nothing.
  const slugs = [full, bare].filter((slug) => slug.includes('-'));
  if (slugs.length === 0) return null;
  const naming = links.filter((url) => {
    try {
      const path = new URL(url).pathname.toLowerCase();
      return !NOT_ABOUT.test(path) && slugs.some((slug) => path.includes(slug));
    } catch {
      return false;
    }
  });
  return naming.sort((a, b) => a.length - b.length)[0] ?? null;
}

/** "www.roswellgov.com/parks" → "roswellgov.com". Null for a bad URL. PURE. */
export function siteOf(url: string | null | undefined): string | null {
  try {
    return new URL(url ?? '').hostname
      .replace(/^www\./, '')
      .split('.')
      .slice(-2)
      .join('.');
  } catch {
    return null;
  }
}

/** Whether a page is one this step may read: an official site's, or a .gov. PURE. */
export function officialPage(url: string | undefined, official: ReadonlySet<string>): boolean {
  const site = siteOf(url);
  return !!site && (official.has(site) || site.endsWith('.gov'));
}

function largest(images: readonly PageImage[], n: number): PageImage[] {
  const kept: PageImage[] = [];
  for (const image of [...images].sort((a, b) => b.width * b.height - a.width * a.height)) {
    if (kept.length >= n) break;
    if (kept.some((k) => k.contentHash === image.contentHash || sameImage(k, image))) continue;
    kept.push(image);
  }
  return kept;
}

export async function runCitySites(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A city's sites are a city film's step." };
  }
  const city = await cityOfRun(sb, run.entity_id);
  if (!city) return { error: 'not_found', message: 'No such city.' };
  const research = (
    run.step_results.agent_research as
      | { agents?: { gemini_a?: { parsed?: { community_site?: string; visit_site?: string } } } }
      | undefined
  )?.agents?.gemini_a?.parsed;
  const sites = [research?.community_site ?? city.website, research?.visit_site].filter(
    (u): u is string => !!u,
  );
  const official = new Set(sites.flatMap((u) => siteOf(u) ?? []));
  const highlights = highlightsOf(run.step_results);
  if (highlights.length === 0 && sites.length === 0) {
    return { error: 'no_research', message: 'Run research and resolve first.' };
  }

  const pages: Array<{ page: string; place: string; result: string }> = [];
  const read = new Set<string>();
  let added = 0;
  const ingest = async (page: string, poiId: string, place: string) => {
    if (read.has(page)) return;
    read.add(page);
    const harvest = await collectPagePhotos(page);
    if ('error' in harvest) {
      pages.push({ page, place, result: harvest.message });
      return;
    }
    const held = await heldHashes(sb, poiId);
    let here = 0;
    for (const image of largest(harvest.images, PHOTOS_PER_PAGE)) {
      const stored = await storePhoto(sb, poiId, held, {
        bytes: image.bytes,
        contentType: image.contentType,
        width: image.width,
        height: image.height,
        source: 'city_site',
        attribution: { source_page: page, source_image: image.url },
      });
      if (stored) here += 1;
    }
    added += here;
    pages.push({ page, place, result: `${here} photo(s)` });
  };

  // The sites' own links: their front page and their pages about the city.
  const about: string[] = [];
  const links = new Set<string>();
  for (const site of sites) {
    const html = await fetchPageHtml(site);
    if (!html) {
      pages.push({ page: site, place: city.name, result: 'could not be read' });
      continue;
    }
    const front = sameOriginPageLinks(html, site, 120).map((l) => l.url);
    const own = front
      .filter((url) => {
        const path = new URL(url).pathname;
        return ABOUT_THE_CITY.test(path) && !NOT_ABOUT.test(path);
      })
      .slice(0, CITY_PAGES_PER_SITE);
    about.push(site, ...own);
    for (const url of front) links.add(url);
    for (const page of own) {
      const inner = await fetchPageHtml(page);
      for (const l of inner ? sameOriginPageLinks(inner, page, 120) : []) links.add(l.url);
    }
  }

  // Each highlight's own page, onto its place: the one research named when it
  // is an official page, and the one the sites' links name. A school's site
  // is the `schools` step's; a neighbourhood has no page.
  const named = new Set<string>();
  for (const h of highlights) {
    if (!h.place_id || h.kind === 'schools' || h.kind === 'homes') continue;
    const own = [
      ...(officialPage(h.source, official) ? [h.source as string] : []),
      ...[pageNaming(h.name, city.name, [...links])].flatMap((page) => page ?? []),
    ];
    if (own.length === 0) continue;
    const poiId = await poiIdOf(sb, h.place_id);
    if (!poiId) continue;
    for (const page of own) {
      named.add(page);
      await ingest(page, poiId, h.name);
    }
  }

  // The sites' pages about the city, onto its general views.
  let viewsId: string | null = null;
  for (const page of about) {
    if (named.has(page)) continue;
    viewsId ??= await ensureCityPlace(sb, city, {
      placeId: cityViewsPlaceId(city.id),
      name: city.name,
      type: 'city_view',
    });
    await ingest(page, viewsId, city.name);
  }

  const result = { added, pages_read: pages.length, sites, pages };
  await saveStep(sb, run, 'ingest', result);
  return { ok: true, added, pages_read: pages.length };
}
