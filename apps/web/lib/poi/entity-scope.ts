/**
 * What the POI discovery and photo fetch need (`poi-actions-core.ts`). A city
 * (phase318) is one of these, but not a `PoiEntityScope`: it has no bucket
 * videos, and `generated_videos` has no `city_id`. A metro area (phase1303)
 * is one as a city is, in tables of its own.
 */
export interface PoiPlaceScope {
  /** Used in log prefixes and error `reason` strings. */
  readonly kind: 'listing' | 'community' | 'city' | 'area';
  /** Log prefix shared by both pipelines. */
  readonly logPrefix: string;

  // ─── entity ───────────────────────────────────────────────────────────
  readonly entityTable: 'listings' | 'communities' | 'cities' | 'metro_areas';
  /** Column that names the entity in user-facing copy. */
  readonly labelColumn: 'address' | 'name';
  /** Used when `labelColumn` is null on the row. */
  readonly labelFallback: string;

  // ─── join tables ──────────────────────────────────────────────────────
  /** Owning FK on the per-scope join tables. */
  readonly idColumn: 'listing_id' | 'community_id' | 'city_id' | 'metro_area_id';
  readonly poiTable: 'listing_pois' | 'community_pois' | 'city_pois' | 'metro_area_pois';
  readonly photoJoinTable:
    | 'listing_poi_photos'
    | 'community_poi_photos'
    | 'city_poi_photos'
    | 'metro_area_poi_photos';

  readonly notFoundReason:
    | 'listing_not_found'
    | 'community_not_found'
    | 'city_not_found'
    | 'area_not_found';
  readonly notFoundMessage: string;

  // ─── messages / routing ───────────────────────────────────────────────
  anchorNotFound(entityId: string): string;
  missingLatLng(label: string): string;
  revalidatePathFor(entityId: string): string;
}

/** A place that also has bucket videos — a listing or a community. */
export interface PoiEntityScope extends PoiPlaceScope {
  readonly kind: 'listing' | 'community';
  readonly entityTable: 'listings' | 'communities';
  /** Owning FK on generated_videos and on the per-scope join tables. */
  readonly idColumn: 'listing_id' | 'community_id';
  /** The other owning FK, explicitly nulled on insert. */
  readonly otherIdColumn: 'listing_id' | 'community_id';
  readonly poiTable: 'listing_pois' | 'community_pois';
  readonly photoJoinTable: 'listing_poi_photos' | 'community_poi_photos';
  /** `generated_videos.scope` discriminator. */
  readonly videoScope: 'listing_intent_bucket' | 'community_intent_bucket';
  readonly notFoundReason: 'listing_not_found' | 'community_not_found';
}

export const COMMUNITY_SCOPE: PoiEntityScope = {
  kind: 'community',
  logPrefix: '[community-poi]',
  entityTable: 'communities',
  labelColumn: 'name',
  labelFallback: 'this community',
  idColumn: 'community_id',
  otherIdColumn: 'listing_id',
  poiTable: 'community_pois',
  photoJoinTable: 'community_poi_photos',
  videoScope: 'community_intent_bucket',
  notFoundReason: 'community_not_found',
  notFoundMessage: 'Community not found.',
  anchorNotFound: (id) => `community ${id} not found`,
  missingLatLng: (label) =>
    `community "${label}" has no lat/lng — geocode the subdivision anchor first`,
  revalidatePathFor: (id) => `/admin/pipeline/community-nearby/${id}`,
};

export const CITY_SCOPE: PoiPlaceScope = {
  kind: 'city',
  logPrefix: '[city-poi]',
  entityTable: 'cities',
  labelColumn: 'name',
  labelFallback: 'this city',
  idColumn: 'city_id',
  poiTable: 'city_pois',
  photoJoinTable: 'city_poi_photos',
  notFoundReason: 'city_not_found',
  notFoundMessage: 'City not found.',
  anchorNotFound: (id) => `city ${id} not found`,
  missingLatLng: (label) => `city "${label}" has no lat/lng — set its town-centre point first`,
  revalidatePathFor: (id) => `/admin/pipeline/city-tours/${id}`,
};

/** A metro area (phase1303): the city's scope over the area's own tables. It has no admin page. */
export const AREA_SCOPE: PoiPlaceScope = {
  kind: 'area',
  logPrefix: '[area-poi]',
  entityTable: 'metro_areas',
  labelColumn: 'name',
  labelFallback: 'this area',
  idColumn: 'metro_area_id',
  poiTable: 'metro_area_pois',
  photoJoinTable: 'metro_area_poi_photos',
  notFoundReason: 'area_not_found',
  notFoundMessage: 'Area not found.',
  anchorNotFound: (id) => `area ${id} not found`,
  missingLatLng: (label) => `area "${label}" has no lat/lng — set its core city's point first`,
  revalidatePathFor: () => '/review',
};

/** Storage bucket for POI photos. Shared by every scope. */
export const POI_PHOTO_BUCKET = 'listing-photos';
