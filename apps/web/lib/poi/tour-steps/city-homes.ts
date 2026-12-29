/**
 * `listings` step for a CITY — what its neighbourhoods look like (phase849).
 *
 * The Homes section was the hard one in every hand-made city: Google's photos
 * of a subdivision are its pool and its sign, and a "residential street" from
 * Commons crops to the trees between the houses (playbook §6). The agents who
 * sell there photograph the neighbourhood from the air and from its common
 * ground, and those shots sit in the FMLS galleries — the community films'
 * own source since phase589.
 *
 *   the neighbourhoods research named (`homes` highlights)
 *       →  the community shots of their newest listings' galleries, the
 *          aerials first, onto a place named for the neighbourhood;
 *   the communities inside its limits that already have a film
 *       →  their gallery place is linked to the city: nothing is fetched twice.
 *
 *   and for a city the feed does not cover — every one outside Georgia —
 *       →  the developments of homes Google Maps holds inside its limits
 *          (phase1462; Bothell's, the first, were named by hand).
 *
 * Which photos is the feed's call (`pickCommunityMedia` reads `ImageOf`), and
 * each goes through `tag`, where one home on its own is dropped like anywhere
 * else.
 */
import { cityLimits } from '@/lib/cities/add-city';
import { highlightsOf } from '@/lib/cities/highlights';
import { insideLimits } from '@/lib/cities/region';
import { BridgeClient, hasBridgeCredentials } from '@/lib/mls/bridge-client';
import { CITY_SCOPE } from '../entity-scope';
import { searchText } from '../google-places';
import { fetchPhotosForPoi } from '../poi-actions-core';
import { cityOfRun, ensureCityPlace, poiIdOf } from './city-places';
import { pickCommunityMedia, storeGalleryPhotos, subdivisionFilter } from './listing-galleries';
import { type RunRow, type TourDb, asJson, mustWrite, saveStep } from './shared';

const MAX_LISTINGS = 6;
const MAX_PER_LISTING = 6;
const MAX_PER_NEIGHBOURHOOD = 10;
/** Filmed communities whose own footage the city may show. */
const MAX_FILMED = 8;
/** The state whose listings FMLS holds. */
const FMLS_STATE = 'GA';
/** Developments taken from the map, and the photographs of each: most are rooms, which `tag` drops. */
const MAX_DEVELOPMENTS = 12;
const PER_DEVELOPMENT = 8;
/** One with fewer is a pin and a sign. */
const DEVELOPMENT_LEAST = 4;
/** What a development of homes is filed as on the map. */
const DEVELOPMENT_SEARCHES = [
  'townhomes in',
  'new home community in',
  'housing development in',
  'single family home community in',
  'condominiums in',
  'planned residential community in',
];

/**
 * What a buyer calls the development a map place is, or null for one that is
 * none: a builder's or an agent's office, a building of flats to rent, a
 * shelter or an association that houses people in need (Seattle's search
 * answered with two villages of tiny homes and Plymouth Housing), a home for
 * the old (all four of Mercer Island's answers were: the map files most of
 * them under `health`, and they call themselves "… Living"). The
 * builder goes from the name ("Arborstone by Tri Pointe Homes", "KB Home Camas
 * Ridge"): on the card it read as an advertisement. PURE.
 */
export function developmentName(
  name: string,
  primaryType: string | null | undefined,
  types: readonly string[] = [],
) {
  if (/apartment|lodging|hotel|store|restaurant|agency|storage|school/.test(primaryType ?? ''))
    return null;
  if (types.includes('health') || /\b(living|senior|retirement|memory care)\b/i.test(name))
    return null;
  const plain = name
    .replace(/\s+(by|from)\s+.+$/i, '')
    .replace(/^(kb homes?|lennar|toll brothers( at)?|pulte|d\.?\s?r\.? horton|mainvue)\s+/i, '')
    .replace(/\s*(condominiums?|condos?|hoa|homeowners association)\s*$/i, '')
    .replace(/\s+(at|-|–)\s*$/i, '')
    .trim();
  if (
    !plain ||
    /\b(apartments?|realty|real estate|realtors?|propert(y|ies)|management|mortgage|construction|contractors?|builders?|remodeling|rentals?|storage|mobile home|rv|tiny homes?|shelter|supportive|affordable|transitional|mission|housing authority)\b/i.test(
      plain,
    ) ||
    /\b(homes?|housing|communities|group|inc|llc|company)\.?$/i.test(plain)
  )
    return null;
  return plain;
}

export async function runCityHomes(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A city's neighbourhoods are a city film's step." };
  }
  const city = await cityOfRun(sb, run.entity_id);
  if (!city) return { error: 'not_found', message: 'No such city.' };

  // The city's filmed communities: their gallery place, as it stands.
  const limits = await cityLimits(sb, city.id);
  const { data: communities, error: filmedErr } = await sb
    .from('communities')
    .select('id, name, city, lat, lng, tour_assemblies!inner(status, agent_film_id)')
    .eq('state', city.state)
    .eq('tour_assemblies.status', 'ready')
    .is('tour_assemblies.agent_film_id', null);
  if (filmedErr)
    return { error: 'read_failed', message: `filmed communities: ${filmedErr.message}` };
  const filmed = (communities ?? [])
    // `communities.city` is the mailing city — White Columns is Milton's by
    // its limits and Alpharetta's by post, and was missed (phase866). The
    // limits say whose it is; the mailing city only where they cannot.
    .filter((c) => inCity(limits, city.name, c.lat, c.lng, c.city))
    .slice(0, MAX_FILMED);
  const linked: string[] = [];
  for (const c of filmed) {
    const poiId = await poiIdOf(sb, `percho:community:${c.id}:listing-galleries`);
    if (!poiId) continue;
    await mustWrite(
      'link a filmed community to the city',
      sb.from('city_pois').upsert(
        {
          city_id: city.id,
          poi_id: poiId,
          intent_bucket: 'other',
          status: 'approved',
          distance_m: null,
        },
        { onConflict: 'city_id,poi_id', ignoreDuplicates: true },
      ),
    );
    linked.push(c.name);
  }

  // The neighbourhoods research named, from the feed.
  const neighbourhoods: Array<{ name: string; result: string }> = [];
  let added = 0;
  const named = highlightsOf(run.step_results).filter((h) => h.kind === 'homes' && h.place_id);
  if (city.state !== FMLS_STATE) {
    const taken = await developmentsOnTheMap(sb, city, limits);
    added = taken.reduce((n, d) => n + d.photos, 0);
    neighbourhoods.push(
      ...taken.map((d) => ({ name: d.name, result: `${d.photos} photo(s) from the map` })),
    );
  } else if (named.length > 0 && !hasBridgeCredentials()) {
    neighbourhoods.push({ name: '—', result: 'no FMLS feed credentials' });
  } else {
    const feed = new BridgeClient();
    for (const h of named) {
      try {
        const listings = await neighbourhoodListings(feed, h.name, limits, city.name);
        const picked = listings
          .flatMap((p) =>
            pickCommunityMedia(p.Media ?? [], p.PoolPrivateYN === true)
              .slice(0, MAX_PER_LISTING)
              .map((m) => ({ listing: p, media: m })),
          )
          // From the air first: the roofs are what a Homes line needs.
          .sort(
            (a, b) =>
              Number(/aerial/i.test(b.media.ImageOf ?? '')) -
              Number(/aerial/i.test(a.media.ImageOf ?? '')),
          );
        if (picked.length === 0) {
          neighbourhoods.push({
            name: h.name,
            result: `no community photo in ${listings.length} listing(s)`,
          });
          continue;
        }
        const poiId = await ensureCityPlace(sb, city, {
          placeId: h.place_id as string,
          name: h.name,
          type: 'community_amenity',
        });
        const stored = await storeGalleryPhotos(sb, poiId, picked, MAX_PER_NEIGHBOURHOOD);
        added += stored.added;
        neighbourhoods.push({
          name: h.name,
          result: `${stored.added} photo(s) from ${stored.used.size} listing(s)`,
        });
      } catch (err) {
        neighbourhoods.push({ name: h.name, result: (err as Error).message.slice(0, 160) });
      }
    }
  }

  const result = { added, filmed_communities: linked, neighbourhoods };
  await saveStep(sb, run, 'listings', result);
  return { ok: true, added, linked: linked.length, neighbourhoods: neighbourhoods.length };
}

/** The developments of homes the map holds inside the limits, their photographs fetched. */
async function developmentsOnTheMap(
  sb: TourDb,
  city: { id: string; name: string; state: string; lat: unknown; lng: unknown },
  limits: unknown,
): Promise<Array<{ name: string; photos: number }>> {
  const center = { lat: Number(city.lat), lng: Number(city.lng) };
  const found = new Map<
    string,
    { name: string; place: Awaited<ReturnType<typeof searchText>>[number] }
  >();
  for (const what of DEVELOPMENT_SEARCHES) {
    const places = await searchText(`${what} ${city.name}, ${city.state}`, {
      center,
      radiusMeters: 10_000,
    });
    for (const place of places) {
      const name = developmentName(place.displayName?.text ?? '', place.primaryType, place.types);
      const at = place.location;
      if (!name || !at || found.has(place.id)) continue;
      if ((place.photos?.length ?? 0) < DEVELOPMENT_LEAST) continue;
      if (!insideLimits(limits, { lat: at.latitude, lng: at.longitude })) continue;
      found.set(place.id, { name, place });
    }
  }
  const taken: Array<{ name: string; photos: number }> = [];
  for (const { name, place } of [...found.values()].slice(0, MAX_DEVELOPMENTS)) {
    const poiId = await ensureCityPlace(sb, city, {
      placeId: place.id,
      name,
      type: 'community_amenity',
    });
    // What `fetchPhotosForPoi` reads the photographs' names from.
    await mustWrite(
      'keep a development as the map has it',
      sb
        .from('pois')
        .update({ raw_place: asJson(place), formatted_address: place.formattedAddress ?? null })
        .eq('id', poiId),
    );
    const got = await fetchPhotosForPoi(CITY_SCOPE, city.id, poiId, {
      max: PER_DEVELOPMENT,
      actor: 'service',
      topUp: true,
    });
    taken.push({ name, photos: got.fetched + got.reused });
  }
  return taken;
}

/** Inside the city's limits; by the mailing city only where there are none. PURE. */
function inCity(
  limits: unknown,
  cityName: string,
  lat: number | string | null,
  lng: number | string | null,
  mailingCity: string | null | undefined,
): boolean {
  const inside =
    lat == null || lng == null
      ? null
      : insideLimits(limits, { lat: Number(lat), lng: Number(lng) });
  return inside ?? (mailingCity ?? '').toLowerCase() === cityName.toLowerCase();
}

/**
 * The names a neighbourhood may be filed under in the feed: as research gave
 * it, then without the "Country Club" an answer adds ("White Columns Country
 * Club" is "White Columns" in FMLS, phase866). PURE.
 */
export function subdivisionNames(name: string): string[] {
  const bare = name
    .replace(
      /\s+(golf (and|&) country club|country club|golf club|subdivision|neighbou?rhood|community)$/i,
      '',
    )
    .trim();
  return bare && bare.toLowerCase() !== name.trim().toLowerCase() ? [name, bare] : [name];
}

/**
 * A neighbourhood's newest listings in the city. The feed's `City` is the
 * mailing city too, so a listing's own point decides (phase866).
 */
async function neighbourhoodListings(
  feed: BridgeClient,
  name: string,
  limits: unknown,
  cityName: string,
) {
  for (const n of subdivisionNames(name)) {
    const res = await feed.listProperties(
      { raw: subdivisionFilter(n, null) },
      MAX_LISTINGS * 3,
      0,
      'ListingContractDate desc',
    );
    const here = res.value
      .filter((p) => inCity(limits, cityName, p.Latitude, p.Longitude, p.City))
      .slice(0, MAX_LISTINGS);
    if (here.length > 0) return here;
  }
  return [];
}
