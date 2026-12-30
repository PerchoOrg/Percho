/**
 * Ingest the photos on a web page into `poi_photos` for review.
 *
 * Google Places has no photos of an HOA pool or a builder's amenity centre —
 * they are not listed businesses — so the good imagery for a subdivision lives
 * on the community's own site. An admin pastes that page's URL; every image on
 * it lands in the photo table as `pending`, and the existing approve/reject
 * buttons decide what the tour may use. Nothing here auto-approves.
 *
 * The photos attach to one synthetic POI per (community, label), so a page of
 * pool photos and a page of clubhouse photos stay separable in the tour.
 */

import { createHash } from 'node:crypto';
import { readAllPages } from '@/lib/supabase/paginate';
import { createServiceClient } from '@/lib/supabase/server';
import { imageSizeOf } from './image-size';
import { askedFor, filenameWidth, sameImage } from './same-image';
import { storePoiPhoto } from './store-photo';

/** A page's own chrome — logos, spacers, share icons — is never content. */
const MIN_EDGE_PX = 400;
/** Anything smaller is an icon or a tracking pixel, whatever its dimensions. */
const MIN_BYTES = 20_000;
/**
 * One page should not be able to enqueue an unbounded fetch.
 *
 * Raised from 40 to 80 (owner 2026-08-22) once the slots held distinct
 * photographs rather than resize variants of the same one: Bellmoore Park
 * offers 79 candidates after furniture is removed, and 40 threw away half a
 * gallery. Downloads are not what this guards — all 79 fetch in 2.2s / 28 MB.
 * It guards the uploads and the two DB round trips each image costs, against
 * the route's 300s maxDuration.
 */
const MAX_IMAGES = 80;
const FETCH_TIMEOUT_MS = 15_000;

/**
 * Paths that hold a site's furniture rather than its content.
 *
 * Size alone does not catch these: a decorative illustration is easily bigger
 * than 400px and 20 KB. Forsyth County's theme shipped
 * `/themes/…/assets/img/graphics/graphic-boat-launch.png`, a stylised drawing
 * of a dock, which passed every other filter and landed in Aberdeen's photo
 * table as an amenity (2026-08-19). A drawing is not a photograph of anywhere.
 *
 * Brand marks joined the list on 2026-09-02, when the listing surface's first
 * real page — a John Wieland quick move-in — kept exactly one image out of ten
 * and it was the footer signature, `/-/media/images/footer-logos/jwhn-sig-1.png`
 * at 1806x578. A logo is comfortably over the size floor and lives under a
 * content path, so nothing else here would ever have caught it. The prefix
 * alternative is what `footer-logos` needs; a bare `logos?` segment would not
 * match it.
 *
 * `parking-page` is the site builder's stock background for a domain with no
 * site yet: Oakhurst's association had one, and its film opened on a river in
 * no part of Decatur (phase1139).
 */
const CHROME_PATH =
  /\/(themes?|assets|static|dist|graphics|icons?|sprites?|ui|chrome|favicons?|parking-page|(?:[a-z]+-)?logos?)\//i;

/**
 * A URL that is a page's furniture rather than its content, judged without
 * downloading it. Cheap enough to run over every image on the page, which is
 * the whole point: it has to happen before MAX_IMAGES, not inside it.
 */
export function isFurniture(url: string): boolean {
  const { pathname } = new URL(url);
  return CHROME_PATH.test(pathname) || /\.svg$/i.test(pathname);
}

/**
 * A picture the site itself files as the AREA, not the community: its file is
 * named `area-…`, `nearby-…` or `surroundings-…`.
 *
 * Why (phase1063.11): a builder's community page carries pictures of the town
 * around it among its own — a park, a main street, another neighbourhood's
 * green — and every picture of that page is ingested under the community.
 * UnionMain's Echo Park page had `…/community/<id>/area-2-….webp`, a lawn and
 * detached houses, on a community of townhomes and condos; the tagger named it
 * "Echo Park Green Space", the plan opened the film on it as its one shot
 * inside the community, and the film went on show (taken off 2026-12-18).
 *
 * Only the START of the file's name counts: `play-area-1.jpg` is the
 * community's own playground. An image proxy (`/_next/image?url=…`) is read
 * through to the file it serves.
 */
const AREA_FILE = /^(area|nearby|surroundings?)[-_]/i;

/**
 * A page the site itself calls the area: every picture on it is somewhere
 * else. Fairfield Plantation's `/Local_Area` page gave its film Villa Rica's
 * amphitheater as the community's own (phase1139).
 */
const AREA_PAGE = /\/(the[-_])?(local|surrounding|nearby)[-_]?(area|attractions?)s?\b/i;
export function isAreaPage(pageUrl: string): boolean {
  return AREA_PAGE.test(new URL(pageUrl).pathname);
}

export function isOfTheArea(url: string): boolean {
  const parsed = new URL(url);
  const behind = parsed.searchParams.get('url');
  const paths = [parsed.pathname];
  if (behind) {
    try {
      paths.push(new URL(behind, parsed).pathname);
    } catch {
      // Not a URL: the proxy's own path is all there is to judge.
    }
  }
  return paths.some((path) => AREA_FILE.test(decodeURIComponent(path.split('/').pop() ?? '')));
}

export interface IngestResult {
  poi_id: string;
  poi_name: string;
  found: number;
  added: number;
  skipped: Array<{ url: string; reason: string }>;
}

/** The entities that actually turn up inside a URL-bearing attribute. */
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/**
 * An attribute value with its HTML entities resolved.
 *
 * `&amp;` is the one that matters. A resize CDN's URL is written into the
 * markup as `?width=300&amp;ois=7796e8e`, and handing that back verbatim asks
 * for a parameter literally named `amp;ois` — so the signature the CDN checks
 * goes missing. Providence's shrugs and serves a default; a stricter one would
 * answer 403 and the page would look like it had no photos on it.
 */
function decodeEntities(value: string): string {
  return value.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, ref: string) => {
    const key = ref.toLowerCase();
    if (!key.startsWith('#')) return NAMED_ENTITIES[key] ?? whole;
    const code = key.startsWith('#x') ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
    // A malformed numeric entity is not worth throwing the whole page away for.
    if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return whole;
    return String.fromCodePoint(code);
  });
}

/** The declared pixel width of a variant, or null if it does not claim one. */
function declaredWidth(url: URL, descriptor: number | undefined): number | null {
  if (descriptor !== undefined) return descriptor;
  const param = url.searchParams.get('width');
  if (param === null) return null;
  const parsed = Number(param);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Every image a page points at, absolute, de-duplicated, at its largest size.
 *
 * Covers three shapes because real community sites use all of them: `<img
 * src>`, `srcset` candidate lists, and — the Aberdeen photo album's shape — an
 * `<a href>` pointing straight at the full-size JPEG, where the `<img>` is
 * only a thumbnail.
 *
 * One photograph must come back as one URL. The Providence Group serves every
 * image at four widths (300 / 400 / 1000 / 1920), and counting those as four
 * images did two kinds of damage at once: Bellmoore Park's page yielded 309
 * "images" for ~100 real ones, so `MAX_IMAGES` was spent about ten photos in,
 * and the variant reached first in document order was the 300px thumbnail,
 * which then failed the size floor. Six photos survived, none of them of an
 * amenity, out of a 62-photo gallery (owner 2026-08-22).
 *
 * So variants that *declare* a width — a `w` descriptor, a `width=` query, or
 * a known width baked into the filename (`filenameWidth`) — collapse onto
 * their path and the widest one wins. Anything that declares no
 * width keys on its full URL and is left alone: `?size=full` and `?size=thumb`
 * are not knowably the same picture, and guessing costs a photo.
 */
export function extractImageUrls(html: string, pageUrl: string): string[] {
  /** key → the widest variant seen for it so far. Insertion order is kept. */
  const best = new Map<string, { url: string; width: number }>();

  const add = (raw: string | undefined, descriptor?: number) => {
    if (!raw) return;
    const trimmed = decodeEntities(raw.trim());
    if (!trimmed || trimmed.startsWith('data:')) return;
    let parsed: URL;
    try {
      parsed = new URL(trimmed, pageUrl);
    } catch {
      /* a malformed src is not worth failing the page over */
      return;
    }
    const declared = declaredWidth(parsed, descriptor);
    const named = declared === null ? filenameWidth(parsed.pathname) : null;
    const width = declared ?? named?.width ?? null;
    const key =
      declared !== null
        ? `${parsed.origin}${parsed.pathname}${askedFor(parsed.toString())}`
        : named
          ? `${parsed.origin}${named.key}`
          : parsed.toString();
    const seen = best.get(key);
    if (!seen || (width ?? 0) > seen.width) {
      best.set(key, { url: parsed.toString(), width: width ?? 0 });
    }
  };

  for (const m of html.matchAll(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) {
    // "a.jpg 480w, b.jpg 960w" — URL first, then an optional size descriptor.
    for (const candidate of (m[1] ?? '').split(',')) {
      const [url, size] = candidate.trim().split(/\s+/);
      add(url, size?.endsWith('w') ? Number(size.slice(0, -1)) : undefined);
    }
  }
  for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+\.(?:jpe?g|png|webp))["']/gi)) {
    add(m[1]);
  }

  return [...best.values()].map((v) => v.url);
}

const LINK = /<a\b[^>]*?\bhref\s*=\s*["']([^"']*)["'][^>]*>[\s\S]*?<\/a>/gi;

/**
 * A page without its tiles: a picture that is a link to another page of the
 * same site shows what THAT page is about.
 *
 * Macon's tourism site ends its page on the Ocmulgee Mounds with tiles for its
 * parks, its orchards and its kayaking, and the footbridge of Amerson River
 * Park played as the Mounds under a card on their trails. Of 39 such pictures
 * on 185 official pages, 35 were of somewhere else (phase1518). A link out of
 * the site stays (the Mounds' own pictures lead to nps.gov), and so does one to
 * the file itself, which is how a gallery opens a photograph. PURE.
 */
export function withoutTiles(html: string, pageUrl: string): string {
  const page = new URL(pageUrl);
  const site = (u: URL) => u.hostname.replace(/^www\./, '');
  const at = (u: URL) => u.pathname.replace(/\/$/, '');
  return html.replace(LINK, (link: string, href: string) => {
    let to: URL;
    try {
      to = new URL(decodeEntities(href.trim()), page);
    } catch {
      return link;
    }
    const stays =
      site(to) !== site(page) ||
      at(to) === at(page) ||
      /\.(jpe?g|png|webp)$/i.test(to.pathname) ||
      extractImageUrls(link, pageUrl).includes(to.toString());
    return stays ? link : '';
  });
}

/** What a page calls itself: its title and its headings. PURE. */
export function headingOf(html: string): string {
  return [...html.matchAll(/<(title|h1)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => decodeEntities((m[2] ?? '').replace(/<[^>]+>/g, ' ')).trim())
    .join(' | ');
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        // Some community sites 403 an unidentified client.
        'User-Agent': 'PerchoBot/1.0 (+https://percho.com)',
        ...(init?.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * True when a request for one page was answered with a different one.
 *
 * A builder retires a community's page and redirects it to the site's home
 * page; the home page shows every community the builder sells. Harvest Park's
 * `/harvest-park` did exactly that, and 26 photos of other subdivisions —
 * one with "Ward's Crossing" on its entrance sign — were filed as Harvest
 * Park's own (phase366.18).
 *
 * The test is the page's own name: the last segment of the path we asked for
 * must still be in the path we got. A move to https, to `www`, to a trailing
 * slash or to a longer path that keeps the name is the same page; a request
 * for a site's root names no page and is never "away". PURE.
 */
export function redirectedAway(requestedUrl: string, finalUrl: string): boolean {
  let slug: string;
  let finalPath: string;
  try {
    slug = new URL(requestedUrl).pathname.split('/').filter(Boolean).at(-1) ?? '';
    finalPath = new URL(finalUrl || requestedUrl).pathname;
  } catch {
    return false;
  }
  if (!slug) return false;
  return !decodeURIComponent(finalPath)
    .toLowerCase()
    .includes(decodeURIComponent(slug).toLowerCase());
}

/**
 * A page's HTML, fetched the way this module fetches everything else.
 *
 * Exported for the ingest step's link harvest (`tour-steps/ingest.ts`), which
 * needs the same User-Agent — a community site that 403s an unidentified
 * client would otherwise appear to have no subpages rather than no access.
 * Null on any failure: a site that will not answer is a source we skip, not a
 * run we fail.
 */
export async function fetchPageHtml(pageUrl: string): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(pageUrl);
    if (!res.ok || redirectedAway(pageUrl, res.url)) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function titleCase(s: string): string {
  return s
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** One image a page yielded, downloaded and checked. */
export interface PageImage {
  /** Where it came from — kept for the skip list and for attribution. */
  url: string;
  bytes: Buffer;
  contentType: string;
  width: number;
  height: number;
  contentHash: string;
}

export interface PagePhotoHarvest {
  /** What the page calls itself (`headingOf`). */
  heading: string;
  /** Every image URL the page pointed at, before any filtering. */
  found: number;
  images: PageImage[];
  skipped: Array<{ url: string; reason: string }>;
}

/**
 * Every usable photograph on a page, downloaded and measured.
 *
 * Lifted out of `ingestPagePhotos` (2026-09-02) when the home tour grew the
 * same paste-a-URL box. Everything up to "these are the bytes worth keeping"
 * is identical for a community and for a listing; only the rows written
 * afterwards differ. Duplicating the filters is how the two surfaces would
 * quietly stop agreeing about what site furniture is.
 */
export async function collectPagePhotos(
  pageUrl: string,
  /** False on a page about one place of many: its links' pictures are left out (`withoutTiles`). */
  { tiles = true }: { tiles?: boolean } = {},
): Promise<PagePhotoHarvest | { error: string; message: string }> {
  let html: string;
  try {
    const res = await fetchWithTimeout(pageUrl);
    if (!res.ok) {
      return { error: 'fetch_failed', message: `${pageUrl} returned HTTP ${res.status}.` };
    }
    if (redirectedAway(pageUrl, res.url)) {
      return {
        error: 'fetch_failed',
        message: `${pageUrl} now redirects to ${res.url} — not this community's page.`,
      };
    }
    html = await res.text();
  } catch (err) {
    return {
      error: 'fetch_failed',
      message: `Could not load ${pageUrl}: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }

  const urls = extractImageUrls(tiles ? html : withoutTiles(html, pageUrl), pageUrl);
  if (urls.length === 0) {
    return { error: 'no_images', message: 'No images found on that page.' };
  }

  const skipped: PagePhotoHarvest['skipped'] = [];

  // Furniture is rejected on the URL alone, and — this is the point — before
  // MAX_IMAGES is applied. Deciding it inside the capped loop meant a header
  // full of icons could spend the whole budget before the first photograph:
  // thirteen of Bellmoore Park's first forty slots went to SVG chrome. An SVG
  // is furniture by definition here; `imageSizeOf` reads JPEG and PNG only, so
  // one could never have become a photo.
  const areaPage = isAreaPage(pageUrl);
  const candidates: string[] = [];
  for (const url of urls) {
    if (isFurniture(url)) {
      skipped.push({ url, reason: 'site furniture, not content' });
    } else if (areaPage || isOfTheArea(url)) {
      skipped.push({ url, reason: 'the site’s picture of the area, not the community' });
    } else {
      candidates.push(url);
    }
  }
  // Say so when the cap bites. Silent truncation is what made this look like a
  // page with no photos on it rather than a page we stopped reading.
  for (const url of candidates.slice(MAX_IMAGES)) {
    skipped.push({ url, reason: `past the ${MAX_IMAGES}-image limit for one page` });
  }

  const images: PageImage[] = [];
  for (const url of candidates.slice(0, MAX_IMAGES)) {
    let bytes: Buffer;
    let contentType: string;
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        skipped.push({ url, reason: `HTTP ${res.status}` });
        continue;
      }
      contentType = res.headers.get('content-type') ?? 'image/jpeg';
      bytes = Buffer.from(await res.arrayBuffer());
    } catch {
      skipped.push({ url, reason: 'download failed' });
      continue;
    }

    if (bytes.length < MIN_BYTES) {
      skipped.push({ url, reason: `too small (${Math.round(bytes.length / 1024)} KB)` });
      continue;
    }
    const size = imageSizeOf(bytes);
    if (!size) {
      skipped.push({ url, reason: 'not a JPEG, PNG or WebP' });
      continue;
    }
    if (size.width < MIN_EDGE_PX || size.height < MIN_EDGE_PX) {
      skipped.push({ url, reason: `too small (${size.width}x${size.height})` });
      continue;
    }

    images.push({
      url,
      bytes,
      contentType,
      width: size.width,
      height: size.height,
      contentHash: createHash('sha256').update(bytes).digest('hex'),
    });
  }

  return { heading: headingOf(html), found: urls.length, images, skipped };
}

/**
 * Content hashes of every photo on every POI linked to the community, and the
 * site photos it holds (source URL and size), for `sameImage`.
 */
async function communityKnownPhotos(
  sb: ReturnType<typeof createServiceClient>,
  communityId: string,
): Promise<{
  hashes: Set<string>;
  sitePhotos: Array<{ url: string; width: number; height: number }>;
}> {
  const links = await readAllPages<{ poi_id: string }>((from, to) =>
    sb.from('community_pois').select('poi_id').eq('community_id', communityId).range(from, to),
  );
  const poiIds = links.map((l) => l.poi_id);
  const hashes = new Set<string>();
  const sitePhotos: Array<{ url: string; width: number; height: number }> = [];
  // Chunked: a long `in (...)` list overruns the request URL.
  for (let i = 0; i < poiIds.length; i += 100) {
    const chunk = poiIds.slice(i, i + 100);
    const rows = await readAllPages<{
      content_hash: string | null;
      attribution: unknown;
      width_px: number | null;
      height_px: number | null;
    }>((from, to) =>
      sb
        .from('poi_photos')
        .select('content_hash, attribution, width_px, height_px')
        .in('poi_id', chunk)
        .not('content_hash', 'is', null)
        .range(from, to),
    );
    for (const r of rows) {
      if (r.content_hash) hashes.add(r.content_hash);
      const source = (r.attribution as { source_image?: unknown } | null)?.source_image;
      if (typeof source === 'string' && r.width_px && r.height_px) {
        sitePhotos.push({ url: source, width: r.width_px, height: r.height_px });
      }
    }
  }
  return { hashes, sitePhotos };
}

export async function ingestPagePhotos(
  communityId: string,
  pageUrl: string,
  label: string,
): Promise<IngestResult | { error: string; message: string }> {
  const sb = createServiceClient();

  const { data: community } = (await sb
    .from('communities')
    .select('id, name, city, state')
    .eq('id', communityId)
    .maybeSingle()) as {
    data: { id: string; name: string; city: string | null; state: string | null } | null;
  };
  if (!community) return { error: 'not_found', message: 'No such community.' };

  const harvest = await collectPagePhotos(pageUrl);
  if ('error' in harvest) return harvest;

  const poiName = `${community.name} ${titleCase(label)}`;
  const placeId = `percho:community:${community.id}:${label.toLowerCase().replace(/\s+/g, '-')}`;
  const { data: poi, error: poiErr } = (await sb
    .from('pois')
    .upsert(
      {
        google_place_id: placeId,
        display_name: poiName,
        formatted_address: [community.city, community.state].filter(Boolean).join(', '),
        primary_type: 'community_amenity',
        types: ['community_amenity'],
      },
      { onConflict: 'google_place_id' },
    )
    .select('id')
    .single()) as { data: { id: string } | null; error: { message: string } | null };
  if (poiErr || !poi) {
    return { error: 'poi_failed', message: poiErr?.message ?? 'Could not create the POI.' };
  }

  await sb.from('community_pois').upsert(
    {
      community_id: community.id,
      poi_id: poi.id,
      intent_bucket: 'amenities',
      // 'approved' is the POI link, not the photos: the admin chose this page,
      // so the place belongs to the community. Each PHOTO still arrives
      // pending and is approved one by one in the table below.
      status: 'approved',
      distance_m: 0,
    },
    { onConflict: 'community_id,poi_id' },
  );

  const skipped: IngestResult['skipped'] = [...harvest.skipped];
  const queued: string[] = [];
  let added = 0;

  // Every photo this COMMUNITY already holds, not just this page's POI
  // (phase313). A builder's main, event and quick-move-in pages share one
  // gallery; deduping per POI let Northbrooke store each picture 3–5 times.
  const { hashes: known, sitePhotos } = await communityKnownPhotos(sb, community.id);

  // Largest first, so of one picture's sizes the biggest is the one kept.
  const bySize = [...harvest.images].sort((a, b) => b.width * b.height - a.width * a.height);
  for (const image of bySize) {
    const { url, bytes, contentType, contentHash } = image;
    if (known.has(contentHash)) {
      skipped.push({ url, reason: 'already ingested' });
      continue;
    }
    if (sitePhotos.some((p) => sameImage(p, image))) {
      skipped.push({ url, reason: 'another size of a photo already ingested' });
      continue;
    }
    known.add(contentHash);
    sitePhotos.push(image);

    const stored = await storePoiPhoto(sb, poi.id, {
      bytes,
      contentType,
      width: image.width,
      height: image.height,
      source: 'community_site',
      attribution: { source_page: pageUrl, source_image: url },
      contentHash,
    });
    if (!stored.ok) {
      skipped.push({
        url,
        reason: `${stored.stage === 'upload' ? 'upload' : 'insert'} failed: ${stored.message}`,
      });
      continue;
    }

    queued.push(stored.id);
    added += 1;
  }

  return { poi_id: poi.id, poi_name: poiName, found: harvest.found, added, skipped };
}
