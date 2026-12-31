import { stateName } from '@/lib/cities/add-city';
import { highlightsOf } from '@/lib/cities/highlights';
import { parsePoint } from '@/lib/feed/segment-points';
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
  type CommonsCity,
  type CommonsFile,
  type CommonsPlace,
  commonsLicenceOk,
  commonsSearchUrl,
  isOfCity,
  isOfPlace,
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
  `the of and at park school high middle elementary center centre city county community historic
  history district national area unit street road trail greenway river town square hall old mill
  museum memorial library hospital recreation market garden gardens creek big east west north south
  home house plantation heart college station`.split(/\s+/),
);
/** Google's "3rd street park" is Macon's "Third Street Park". */
const ORDINALS = new Map(
  'first second third fourth fifth sixth seventh eighth ninth tenth'
    .split(' ')
    .map((word, i) => [`${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'}`, word]),
);
/** "Public" is in half the libraries' names and says nothing. */
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && w !== 'public')
    .map((w) => ORDINALS.get(w) ?? w);

/** A place's own words, the city's name left out, and which of them tell it from others. */
function namingWords(place: string, city: string) {
  const cityWords = wordsOf(city);
  const all = wordsOf(place).filter((w) => !cityWords.includes(w));
  return { cityWords, all, distinctive: all.filter((w) => !GENERIC.has(w)) };
}

/** Words that may stand before a place's common words and make no other name of them. */
const PLAIN = new Set('the old new historic downtown former inside outside'.split(' '));
/** Things a town has several of, each with its own name. */
const BUILDING = new Set(
  'school library museum hospital courthouse theatre theater church cemetery university college census'.split(
    ' ',
  ),
);
/** A title's or a name's words as they are compared: "Apalachee HS" is Apalachee High School. */
const saidIn = (s: string) => wordsOf(s.replace(/^File:/, '').replace(/\bHS\b/g, 'High School'));

/**
 * Whether a Commons file's title names the place: its name together, or every
 * distinctive word of it ("Bulloch", "Barrington") where the title names no
 * other building. A name made only of common words ("Town Square", "Old Mill
 * Park") wants the city's beside it and no other name before it.
 *
 * Any two of its common words, wherever they stood, used to do (until
 * phase1518): Dallas Public Library had the New Georgia Public Library, Grayson
 * Park the field of Bay Creek Park, and Monroe Area High School a catalogue of
 * 1876. Together was not enough either (until phase1572): Roswell High School
 * was shown by "Centennial High School (Roswell, Georgia)", Milton's by
 * "Cambridge High School, Milton, GA". PURE.
 */
export function namesPlace(
  title: string,
  place: string,
  city: string,
  /** Its state in full: "Milton, Georgia City Hall" has it before the common words. */
  state = '',
): boolean {
  const said = saidIn(title);
  const name = saidIn(place);
  const cityWords = wordsOf(city);
  const own = name.filter((w) => !cityWords.includes(w));
  const distinctive = own.filter((w) => !GENERIC.has(w));
  /** Where these words stand together in the title. */
  const startsOf = (words: readonly string[]) =>
    words.length === 0
      ? []
      : said.flatMap((_, i) => (words.every((w, j) => said[i + j] === w) ? [i] : []));

  if (distinctive.length > 0) {
    if (startsOf(name).length > 0 || startsOf(own).length > 0) return true;
    // Its words apart name a school's town ("Milton") as often as the school.
    if (own.includes('school')) return false;
    const another = said.some((w) => BUILDING.has(w) && !name.includes(w));
    return !another && distinctive.every((w) => said.includes(w));
  }
  if (!cityWords.every((w) => said.includes(w))) return false;
  if (startsOf(name).length > 0) return true;
  return (
    own.length > 1 &&
    startsOf(own).some((i) => {
      const before = said[i - 1];
      if (!before || PLAIN.has(before) || /^\d+$/.test(before)) return true;
      return cityWords.includes(before) || wordsOf(state).includes(before);
    })
  );
}

/**
 * Whether a page is about the place, by what its address, title and heading
 * say: one distinctive word is enough, for a site has its own name for a place
 * (Google's "Depot Park History Center" is Acworth's "Depot Park"); of a name
 * made only of common words, two. PURE.
 */
export function isPageOf(said: string, place: string, city: string): boolean {
  const have = new Set(wordsOf(said));
  const { all, distinctive } = namingWords(place, city);
  if (distinctive.length > 0) return distinctive.some((w) => have.has(w));
  return all.length > 0 && all.filter((w) => have.has(w)).length >= Math.min(2, all.length);
}

/** A place's row, as a Commons file is held against it. */
export async function commonsPlaceOf(sb: TourDb, poiId: string): Promise<CommonsPlace> {
  const { data } = await sb
    .from('pois')
    .select('display_name, formatted_address, location')
    .eq('id', poiId)
    .maybeSingle();
  return {
    name: data?.display_name ?? '',
    address: data?.formatted_address ?? null,
    at: parsePoint(data?.location),
  };
}

/**
 * Up to `max` of `files` stored on a place — licence and width checked, and
 * that it is of `place` (`isOfPlace`) or, for the city's general views, of this
 * city and not of one that shares its name (`isOfCity`), each file once per run
 * (`taken`). How many were stored. Shared with the `shots` step (phase859).
 */
export async function storeCommonsFiles(
  sb: TourDb,
  poiId: string,
  files: readonly CommonsFile[],
  max: number,
  taken: Set<string>,
  city: CommonsCity,
  place?: CommonsPlace,
): Promise<number> {
  const held = await heldHashes(sb, poiId);
  let here = 0;
  for (const f of files) {
    if (here >= max) break;
    if (taken.has(f.title) || !commonsLicenceOk(f.licence) || f.width < MIN_WIDTH_PX) continue;
    if (!(place ? isOfPlace(f, place, city) : isOfCity(f, city))) continue;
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
  const where = { name: city.name, state, code: city.state, lat: city.lat, lng: city.lng };
  const take = async (
    poiId: string,
    name: string,
    files: CommonsFile[],
    max: number,
    place?: CommonsPlace,
  ) => {
    const here = await storeCommonsFiles(sb, poiId, files, max, taken, where, place);
    added += here;
    places.push({ place: name, found: files.length, added: here });
  };

  for (const h of highlightsOf(run.step_results)) {
    if (!h.place_id || h.kind === 'homes') continue;
    const poiId = await poiIdOf(sb, h.place_id);
    if (!poiId) continue;
    const files = (await searchCommons(`${h.name} ${city.name} ${state}`)).filter((f) =>
      namesPlace(f.title, h.name, city.name, state),
    );
    if (files.length > 0) {
      const place = { ...(await commonsPlaceOf(sb, poiId)), name: h.name };
      await take(poiId, h.name, files, FILES_PER_HIGHLIGHT, place);
    }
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
