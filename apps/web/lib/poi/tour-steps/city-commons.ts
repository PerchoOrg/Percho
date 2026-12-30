import { stateName } from '@/lib/cities/add-city';
import { highlightsOf } from '@/lib/cities/highlights';
/**
 * `commons` step — Wikimedia Commons photos of a city's highlights (phase849).
 * City films only.
 *
 * The hand-made cities each carry 16–40 Commons files, found by a person
 * typing searches (`pnpm city:photos <slug> commons-search`). This is that
 * search as a step: every highlight by its name and the city's, then the city
 * itself, keeping only what a film may use — public domain, CC0 or CC BY
 * (`commonsLicenceOk`; share-alike is refused, a film is a derivative work).
 *
 * A search answers with whatever mentions the words, so a file is taken for a
 * highlight only when its own title names the place or the city
 * (`namesPlace`). The tagger then describes it like any other photo.
 */
import {
  type CommonsFile,
  commonsLicenceOk,
  commonsSearchUrl,
  isOfCity,
  parseCommonsPages,
} from '../commons';
import { imageSizeOf } from '../image-size';
import {
  cityOfRun,
  cityViewsPlaceId,
  ensureCityPlace,
  heldHashes,
  poiIdOf,
  storePhoto,
} from './city-places';
import { type RunRow, type TourDb, saveStep } from './shared';

const USER_AGENT = 'PerchoCityFilms/1.0 (https://www.percho.co)';
const FILES_PER_HIGHLIGHT = 4;
const FILES_OF_THE_CITY = 12;
/** Narrower than this and it cannot fill the film's frame. */
const MIN_WIDTH_PX = 1000;

/** Words a hundred towns' places share: they do not tell one place from another. */
const GENERIC = new Set(
  `the of and at park school high middle elementary center centre city historic district national
  area unit street road trail river town square hall old mill museum memorial library hospital
  recreation market garden gardens creek big east west north south home house plantation heart
  college station`.split(/\s+/),
);
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

/**
 * Whether a Commons file's title names the place: every distinctive word of
 * the place's name ("Bulloch", "Barrington") — or, for a name made only of
 * common words ("Town Square", "Old Mill Park"), the city's name beside two
 * of them. PURE.
 */
export function namesPlace(title: string, place: string, city: string): boolean {
  const have = new Set(wordsOf(title));
  const cityWords = wordsOf(city);
  const all = wordsOf(place).filter((w) => !cityWords.includes(w));
  const distinctive = all.filter((w) => !GENERIC.has(w));
  if (distinctive.length > 0) return distinctive.every((w) => have.has(w));
  return (
    cityWords.every((w) => have.has(w)) &&
    all.filter((w) => have.has(w)).length >= Math.min(2, all.length)
  );
}

/**
 * Up to `max` of `files` stored on a place — licence and width checked, and
 * that it is of this city and not of one that shares its name (`isOfCity`),
 * each file once per run (`taken`). How many were stored. Shared with the
 * `shots` step (phase859).
 */
export async function storeCommonsFiles(
  sb: TourDb,
  poiId: string,
  files: readonly CommonsFile[],
  max: number,
  taken: Set<string>,
  city: Parameters<typeof isOfCity>[1],
): Promise<number> {
  const held = await heldHashes(sb, poiId);
  let here = 0;
  for (const f of files) {
    if (here >= max) break;
    if (taken.has(f.title) || !commonsLicenceOk(f.licence) || f.width < MIN_WIDTH_PX) continue;
    if (!isOfCity(f, city)) continue;
    taken.add(f.title);
    try {
      const res = await fetch(f.downloadUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      const size = imageSizeOf(bytes);
      if (!size) continue;
      const stored = await storePhoto(sb, poiId, held, {
        bytes,
        contentType: res.headers.get('content-type') ?? 'image/jpeg',
        width: size.width,
        height: size.height,
        source: 'wikimedia_commons',
        // What a CC BY credit needs: who, which licence, and the file's page.
        attribution: {
          commons_title: f.title,
          author: f.author,
          licence: f.licence,
          source_page: f.pageUrl,
        },
      });
      if (stored) here += 1;
    } catch {
      // One file that will not download is not the step's failure.
    }
  }
  return here;
}

export async function searchCommons(query: string): Promise<CommonsFile[]> {
  try {
    const res = await fetch(commonsSearchUrl(query, 30), {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(30_000),
    });
    return res.ok ? parseCommonsPages(await res.json()) : [];
  } catch {
    return [];
  }
}

export async function runCityCommons(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "Commons is a city film's step." };
  }
  const city = await cityOfRun(sb, run.entity_id);
  if (!city) return { error: 'not_found', message: 'No such city.' };
  const state = (await stateName(city.state).catch(() => null)) ?? city.state;

  const taken = new Set<string>();
  const places: Array<{ place: string; found: number; added: number }> = [];
  let added = 0;
  const take = async (poiId: string, place: string, files: CommonsFile[], max: number) => {
    const here = await storeCommonsFiles(sb, poiId, files, max, taken, {
      state,
      code: city.state,
      lat: city.lat,
      lng: city.lng,
    });
    added += here;
    places.push({ place, found: files.length, added: here });
  };

  for (const h of highlightsOf(run.step_results)) {
    if (!h.place_id || h.kind === 'homes') continue;
    const poiId = await poiIdOf(sb, h.place_id);
    if (!poiId) continue;
    const files = (await searchCommons(`${h.name} ${city.name} ${state}`)).filter((f) =>
      namesPlace(f.title, h.name, city.name),
    );
    if (files.length > 0) await take(poiId, h.name, files, FILES_PER_HIGHLIGHT);
  }

  // The city itself: streets, aerials, the things no listed place owns.
  const ofCity = (await searchCommons(`${city.name}, ${state}`)).filter((f) =>
    wordsOf(city.name).every((w) => wordsOf(f.title).includes(w)),
  );
  if (ofCity.length > 0) {
    const viewsId = await ensureCityPlace(sb, city, {
      placeId: cityViewsPlaceId(city.id),
      name: city.name,
      type: 'city_view',
    });
    await take(viewsId, city.name, ofCity, FILES_OF_THE_CITY);
  }

  const result = { added, places };
  await saveStep(sb, run, 'commons', result);
  return { ok: true, added, places: places.filter((p) => p.added > 0).length };
}
