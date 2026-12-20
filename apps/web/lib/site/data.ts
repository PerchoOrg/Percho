/**
 * The tours the public site's pages show (phase811, narrowed in phase818):
 * every neighborhood and city that has a tour, as a frame or a tile draws it.
 * The home page plays a few named samples; a city's page lists the
 * neighborhoods in it. The site does not count or list what Percho covers.
 *
 * The same reads the iOS feed makes (`fetchVerticalVideos`,
 * `fetchCommunityPoolByIds`, `fetchCityFilms`), so a tile's figures are the
 * card's figures, and a re-cut tour plays as soon as it is live.
 */
import { type CityFilm, fetchCityFilms } from '@/lib/cities/detail';
import { type PoolCommunityDTO, fetchCommunityPoolByIds } from '@/lib/feed/community-pool';
import {
  type HeroVideoIndex,
  fetchVerticalVideos,
  streamManifestUrl,
  streamPosterUrl,
} from '@/lib/feed/vertical-videos';
import type { PlaceGlance } from '@percho/shared/glance';
import { unstable_cache } from 'next/cache';

export type SiteTour = {
  slug: string;
  name: string;
  /** "Cumming, GA" */
  place: string;
  cover: string;
  videoUrl: string;
  posterUrl: string;
  /** How long the film runs; null when its shot list cannot be read. */
  seconds: number | null;
  /** What homes there cost, as the card prints it; null when the card has none. */
  price: string | null;
  /** The card's other figures: "A+ schools", "3 min to GA-400". */
  facts: string[];
};

export type SiteCityTour = { slug: string; name: string; videoUrl: string; posterUrl: string };

export type SiteData = { tours: SiteTour[]; cityTours: SiteCityTour[] };

export const EMPTY_SITE_DATA: SiteData = { tours: [], cityTours: [] };

/** The card's three figures as a tile prints them: the price apart, the rest as short phrases. */
export function tourFigures(glance: PlaceGlance | undefined): {
  price: string | null;
  facts: string[];
} {
  let price: string | null = null;
  const facts: string[] = [];
  for (const cell of glance?.named ?? glance?.cells ?? []) {
    if (cell.topic === 'potential' && price === null) price = cell.value;
    else facts.push(`${cell.value} ${cell.label}`);
  }
  return { price, facts };
}

type Films = Pick<HeroVideoIndex, 'byCommunity' | 'bodyByCommunity' | 'secondsByCommunity'>;

export function projectSite(
  rows: readonly PoolCommunityDTO[],
  films: Films,
  cityFilms: readonly CityFilm[],
): SiteData {
  const tours: SiteTour[] = [];
  for (const row of rows) {
    // The cut without its closing card where there is one, as the feed plays it.
    const body = films.bodyByCommunity.get(row.id);
    const uid = body?.uid ?? films.byCommunity.get(row.id);
    if (!uid) continue;
    tours.push({
      slug: row.slug,
      name: row.name,
      place: `${row.city}, ${row.state}`,
      cover: row.heroUrl,
      videoUrl: streamManifestUrl(uid),
      posterUrl: streamPosterUrl(uid),
      seconds: films.secondsByCommunity.get(row.id) ?? null,
      ...tourFigures(row.glance),
    });
  }
  tours.sort((a, b) => a.name.localeCompare(b.name));

  const cityTours = cityFilms
    .map((film) => ({
      slug: film.slug,
      name: film.place.name,
      videoUrl: film.videoUrl,
      posterUrl: film.posterUrl,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { tours, cityTours };
}

/**
 * The named tours that are there, in the order named, topped up from the rest
 * to `count` — so a tile whose tour was withdrawn is replaced, not left blank.
 */
export function pickTours(
  tours: readonly SiteTour[],
  slugs: readonly string[],
  count: number,
): SiteTour[] {
  const picked = slugs.flatMap((slug) => tours.find((t) => t.slug === slug) ?? []);
  const rest = tours.filter((t) => !picked.includes(t));
  return [...picked, ...rest].slice(0, count);
}

const readSiteData = unstable_cache(
  async (): Promise<SiteData> => {
    const [films, cityFilms] = await Promise.all([fetchVerticalVideos(), fetchCityFilms()]);
    const rows = await fetchCommunityPoolByIds([...films.byCommunity.keys()]);
    const site = projectSite(rows, films, [...cityFilms.values()]);
    // The reads below this swallow their own failures and answer with nothing.
    // An empty site must not be kept for ten minutes as if it were the answer:
    // phase816's first build prerendered the home page, the reads did not run
    // there, and "no tours" was cached and served.
    if (site.tours.length === 0) throw new Error('no tours were read');
    return site;
  },
  ['site-data:v2'],
  { revalidate: 600 },
);

/** Never throws: without its data the page still says what Percho is. */
export async function fetchSiteData(): Promise<SiteData> {
  try {
    return await readSiteData();
  } catch (err) {
    console.warn('[site] tours unavailable', err instanceof Error ? err.message : err);
    return EMPTY_SITE_DATA;
  }
}
