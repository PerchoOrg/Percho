import { SEVEN_MILES_M } from '@/lib/geo/distance';
import { POI_PHOTO_BUCKET } from '../entity-scope';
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
import { collectPagePhotos, extensionFor } from '../ingest-page-photos';
import { sameImage } from '../same-image';
import { idColumnOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, saveStep } from './shared';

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

  const schools: Array<{ school: string; result: string }> = [];
  let added = 0;
  for (const link of links ?? []) {
    const name = link.pois?.display_name ?? link.poi_id;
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
      const storagePath = `poi/${link.poi_id}/${image.contentHash.slice(0, 32)}${extensionFor(image.contentType)}`;
      const { error: upErr } = await sb.storage
        .from(POI_PHOTO_BUCKET)
        .upload(storagePath, image.bytes, { contentType: image.contentType, upsert: true });
      if (upErr) continue;
      const { error: rowErr } = await sb.from('poi_photos').insert({
        poi_id: link.poi_id,
        source: 'school_site',
        storage_path: storagePath,
        content_hash: image.contentHash,
        width_px: image.width,
        height_px: image.height,
        bytes: image.bytes.length,
        attribution: { source_page: page, source_image: image.url },
        status: 'pending',
        enhanced_status: 'queued',
      });
      if (!rowErr) here += 1;
    }
    added += here;
    schools.push({ school: name, result: `${here} photo(s) from ${page}` });
  }

  const result = { added, schools };
  await saveStep(sb, run, 'schools', result);
  return result;
}
