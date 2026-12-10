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
 * Which photos is the feed's call (`pickCommunityMedia` reads `ImageOf`), and
 * each goes through `tag`, where one home on its own is dropped like anywhere
 * else.
 */
import { cityLimits } from '@/lib/cities/add-city';
import { highlightsOf } from '@/lib/cities/highlights';
import { insideLimits } from '@/lib/cities/region';
import { BridgeClient, hasBridgeCredentials } from '@/lib/mls/bridge-client';
import { cityOfRun, ensureCityPlace, poiIdOf } from './city-places';
import { pickCommunityMedia, storeGalleryPhotos, subdivisionFilter } from './listing-galleries';
import { type RunRow, type TourDb, mustWrite, saveStep } from './shared';

const MAX_LISTINGS = 6;
const MAX_PER_LISTING = 6;
const MAX_PER_NEIGHBOURHOOD = 10;
/** Filmed communities whose own footage the city may show. */
const MAX_FILMED = 8;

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
  if (filmedErr) return { error: 'read_failed', message: `filmed communities: ${filmedErr.message}` };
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
      sb
        .from('city_pois')
        .upsert(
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
  if (named.length > 0 && !hasBridgeCredentials()) {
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
