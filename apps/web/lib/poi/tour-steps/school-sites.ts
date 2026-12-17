import { SEVEN_MILES_M } from '@/lib/geo/distance';
/**
 * `schools` step — photos from a school's own website, for a school Google has
 * no photo of (phase837).
 *
 * Owner 2026-12-09, on Twin Lakes' film with no school in it: 「如果有没有加进来
 * 那就是重大事故」, then 「可以找学校官网」. West Jackson Elementary, West
 * Jackson Middle and Jackson County High were found and resolved, but Google
 * Places has no photograph of any of them, so the plan had nothing to show; the
 * three schools by Sterling on the Lake are the same. Their own sites have
 * dozens.
 *
 * Only for a school with no photo still in play. Each image lands `pending`
 * with `source: 'school_site'` and the page it came from, and goes through
 * `tag` like every other photo, so a crowd, a logo or a flyer is filtered out
 * by the same rules. A school still without a usable photo after this is
 * mentioned in the narration instead (`narration.ts`).
 */
import { getPlaceWebsite } from '../google-places';
import { collectPagePhotos } from '../ingest-page-photos';
import { fetchPhotosForPoi } from '../poi-actions-core';
import { sameImage } from '../same-image';
import { storePoiPhoto } from '../store-photo';
import { idColumnOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, saveStep } from './shared';
import { plannedShots } from './shots';

/** As far as the plan reaches for a school: seven miles. */
const SCHOOL_RADIUS_M = SEVEN_MILES_M;
/** The largest of a site's photos, per school — the tagger is the filter. */
const PHOTOS_PER_SCHOOL = 8;
/** A city's school has its site read until it holds this many photos. */
const CITY_SCHOOL_PHOTOS = 3;

/**
 * Two URLs of one district: the same host, or the same last two labels
 * ("www.jacksonschoolsga.org/wjms" → "wjms.jacksonschoolsga.org"). A school's
 * Places link is often the district's page for it, which redirects to the
 * school's own subdomain — the site ingest's guard against a page that moved
 * to another site turned that away. PURE.
 */
export function sameDistrict(a: string, b: string): boolean {
  try {
    const tail = (u: string) =>
      new URL(u).hostname
        .replace(/^www\./, '')
        .split('.')
        .slice(-2)
        .join('.');
    return tail(a) === tail(b);
  } catch {
    return false;
  }
}

/** A film with no shot of a school looks again at this many, nearest first. */
const UNSEEN_SCHOOLS = 4;
/** Every photo Google holds of a place. */
const ALL_PLACE_PHOTOS = 10;

/**
 * Whether a school's remaining Google photos are fetched (phase1058). PURE.
 *
 * A community's place gets three Google photos, and a school's three are
 * often a stock agency's aerials with its mark in the corner, a sign, a car
 * park — after four rounds of /review on 2026-12-16, 23 boards had no school
 * shot while every school of theirs "held" photos (owner: 「没有学校的这些你再
 * 找找？」). Its own site is no help there: the home pages of Cobb's schools
 * gave 24 photos, every one of pupils at an event. So when a plan has no
 * school in it, the nearest few schools are given the rest of what Google
 * holds — up to ten each — and the tagger and the plan choose again.
 */
export function topsUpSchool(school: {
  /** A plan exists and no school is in it. */
  filmHasNoSchool: boolean;
  /** 0 for the nearest school. */
  nearRank: number;
}): boolean {
  return school.filmHasNoSchool && school.nearRank >= 0 && school.nearRank < UNSEEN_SCHOOLS;
}

/** Where a school's link ends up, if it stays inside the district. */
async function landing(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'PerchoBot/1.0 (+https://percho.com)' },
      signal: AbortSignal.timeout(15_000),
    });
    return res.url && sameDistrict(url, res.url) ? res.url : url;
  } catch {
    return url;
  }
}

export async function runSchoolSites(sb: TourDb, run: RunRow) {
  // A city's schools are its highlights, wherever they stand, and a city film
  // speaks a line over two or three photos of one (phase849): its site is
  // read whenever the school holds fewer than that.
  const city = run.scope.kind === 'city';
  const enough = city ? CITY_SCHOOL_PHOTOS : 1;
  const linksQuery = sb
    .from(poisTableOf(run.scope))
    .select('poi_id, distance_m, pois(display_name, google_place_id)')
    .eq(idColumnOf(run.scope), run.entity_id)
    .eq('intent_bucket', 'schools');
  const { data: links } = (await (city
    ? linksQuery.neq('status', 'rejected')
    : linksQuery.lte('distance_m', SCHOOL_RADIUS_M))) as {
    data: Array<{
      poi_id: string;
      distance_m: number | null;
      pois: { display_name: string | null; google_place_id: string | null } | null;
    }> | null;
  };

  // A community's plan with no school in it (`topsUpSchool`).
  const planned = (city ? [] : plannedShots(run)) as Array<{ bucket?: string | null }>;
  const filmHasNoSchool = planned.length > 0 && !planned.some((sh) => sh.bucket === 'schools');
  const nearest = [...(links ?? [])].sort(
    (a, b) =>
      (a.distance_m ?? Number.POSITIVE_INFINITY) - (b.distance_m ?? Number.POSITIVE_INFINITY),
  );

  const schools: Array<{ school: string; result: string }> = [];
  let added = 0;
  for (const link of links ?? []) {
    const name = link.pois?.display_name ?? link.poi_id;
    if (
      topsUpSchool({ filmHasNoSchool, nearRank: nearest.indexOf(link) }) &&
      link.pois?.google_place_id &&
      !link.pois.google_place_id.startsWith('percho:')
    ) {
      const more = await fetchPhotosForPoi(run.scope.poiScope, run.entity_id, link.poi_id, {
        max: ALL_PLACE_PHOTOS,
        topUp: true,
        actor: 'service',
      });
      added += more.fetched;
      schools.push({ school: name, result: `${more.fetched} more Google photo(s)` });
    }
    const { count } = await sb
      .from('poi_photos')
      .select('id', { count: 'exact', head: true })
      .eq('poi_id', link.poi_id)
      .neq('status', 'rejected');
    if ((count ?? 0) >= enough) continue;

    const placeId = link.pois?.google_place_id;
    const site = placeId && !placeId.startsWith('percho:') ? await getPlaceWebsite(placeId) : null;
    if (!site) {
      schools.push({ school: name, result: 'no website' });
      continue;
    }
    const page = await landing(site);
    const harvest = await collectPagePhotos(page);
    if ('error' in harvest) {
      schools.push({ school: name, result: `${page}: ${harvest.message}` });
      continue;
    }

    const kept: typeof harvest.images = [];
    for (const image of [...harvest.images].sort(
      (a, b) => b.width * b.height - a.width * a.height,
    )) {
      if (kept.length >= PHOTOS_PER_SCHOOL) break;
      if (kept.some((k) => k.contentHash === image.contentHash || sameImage(k, image))) continue;
      kept.push(image);
    }

    let here = 0;
    for (const image of kept) {
      const stored = await storePoiPhoto(sb, link.poi_id, {
        bytes: image.bytes,
        contentType: image.contentType,
        width: image.width,
        height: image.height,
        source: 'school_site',
        attribution: { source_page: page, source_image: image.url },
        contentHash: image.contentHash,
      });
      if (stored.ok) here += 1;
    }
    added += here;
    schools.push({ school: name, result: `${here} photo(s) from ${page}` });
  }

  const result = { added, schools };
  await saveStep(sb, run, 'schools', result);
  return result;
}
