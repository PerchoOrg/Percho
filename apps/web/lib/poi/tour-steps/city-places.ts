import { contentHashOf, storePoiPhoto } from '../store-photo';
import { CITY_TOUR, type TourScope, cityTablesOf } from './scope';
import { type TourDb, asJson, mustWrite } from './shared';

/** The place the city's general views are filed under. Named for the city. */
export const cityViewsPlaceId = (cityId: string) => `percho:city:${cityId}:views`;

/** The place's row, by Google's id or a synthetic one. Null when none is stored. */
export async function poiIdOf(sb: TourDb, placeId: string): Promise<string | null> {
  const { data } = await sb.from('pois').select('id').eq('google_place_id', placeId).maybeSingle();
  return data?.id ?? null;
}

/**
 * A synthetic place of the city's, created if need be and linked `approved`
 * — the pipeline chose it, so `tag` and the script read its photos. Each
 * photo is still judged on its own.
 */
export async function ensureCityPlace(
  sb: TourDb,
  city: { id: string; name: string; state: string },
  place: { placeId: string; name: string; type: 'city_view' | 'community_amenity' },
  /** Whose place it is: a city's, or an area's own (phase1303). */
  scope: TourScope = CITY_TOUR,
): Promise<string> {
  const of = cityTablesOf(scope);
  const { data: poi, error } = await sb
    .from('pois')
    .upsert(
      {
        google_place_id: place.placeId,
        display_name: place.name,
        formatted_address: `${city.name}, ${city.state}`,
        primary_type: place.type,
        types: [place.type],
      },
      { onConflict: 'google_place_id' },
    )
    .select('id')
    .single();
  if (error || !poi) throw new Error(`place not stored: ${error?.message ?? 'no row'}`);
  await mustWrite(
    'link the place to the city',
    sb.from(of.pois).upsert(
      {
        [of.id]: city.id,
        poi_id: poi.id,
        intent_bucket: 'other',
        status: 'approved',
        distance_m: 0,
      },
      { onConflict: `${of.id},poi_id`, ignoreDuplicates: true },
    ),
  );
  return poi.id;
}

/** The pictures a place already holds, by content. */
export async function heldHashes(sb: TourDb, poiId: string): Promise<Set<string>> {
  const { data } = await sb
    .from('poi_photos')
    .select('content_hash')
    .eq('poi_id', poiId)
    .not('content_hash', 'is', null);
  return new Set((data ?? []).flatMap((r) => (r.content_hash ? [r.content_hash] : [])));
}

/**
 * One photo onto a place: `pending`, untagged, like every fetched photo.
 * False when the place holds the same picture already, or the write failed.
 */
export async function storePhoto(
  sb: TourDb,
  poiId: string,
  held: Set<string>,
  photo: {
    bytes: Buffer;
    contentType: string;
    width: number;
    height: number;
    source: 'city_site' | 'wikimedia_commons' | 'community_site';
    attribution: Record<string, unknown>;
  },
): Promise<boolean> {
  const contentHash = contentHashOf(photo.bytes);
  if (held.has(contentHash)) return false;
  const stored = await storePoiPhoto(sb, poiId, {
    ...photo,
    attribution: asJson(photo.attribution),
    contentHash,
  });
  if (!stored.ok) return false;
  held.add(contentHash);
  return true;
}

/** The city a run is for, and what its research found. */
export async function cityOfRun(sb: TourDb, cityId: string) {
  const { data } = await sb
    .from('cities')
    .select('id, name, state, lat, lng, website')
    .eq('id', cityId)
    .maybeSingle();
  return data;
}
