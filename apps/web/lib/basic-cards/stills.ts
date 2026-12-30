/**
 * The photographs of the basic cards, and which place has one (phase1554):
 * read by the cards (`read.ts`), by Search (`search.ts`) and by the Explore
 * pages of the places that have no film.
 *
 * Service role: the photographs and the view are closed to everyone else, and
 * a place with no film is often not `active` yet.
 */
import type { CommunityPhotoDTO } from '@/lib/communities/photos';
import { creditOf } from '@/lib/feed/photo-credits';
import { photoSizedUrl } from '@/lib/photos/sizes';
import type { TypedClient } from '@/lib/supabase/server';
import { KIND_LABEL, SOLD_COLUMNS, type SoldRow, type Still } from './card';
import { KINDS, coverFirst } from './photos';

export type BasicLevel = 'community' | 'city' | 'area';

const OWNER = {
  community: 'community_id',
  city: 'city_id',
  area: 'metro_area_id',
} as const satisfies Record<BasicLevel, string>;

/** The photographs of these places, the card's cover first; one a reviewer took off is left out. */
export async function readStills(
  sb: TypedClient,
  level: BasicLevel,
  ids: readonly string[],
): Promise<Map<string, Still[]>> {
  const out = new Map<string, Still[]>();
  if (ids.length === 0) return out;
  const { data, error } = await sb
    .from('basic_card_photos')
    .select(
      'id, community_id, city_id, metro_area_id, source, kind, name, miles, credit, storage_path, cover_at, appeal:detail->appeal, poi_photos(source, attribution, storage_path, enhanced_path, enhanced_at)',
    )
    .in(OWNER[level], [...ids])
    .is('out_at', null)
    .order('position');
  if (error) throw new Error(`basic card photos: ${error.message}`);
  const rows = new Map<string, typeof data>();
  for (const r of data) {
    const place = r[OWNER[level]];
    if (place) rows.set(place, [...(rows.get(place) ?? []), r]);
  }
  const stillOf = (r: (typeof data)[number]): Still[] => {
    const path = r.storage_path ?? r.poi_photos?.enhanced_path ?? r.poi_photos?.storage_path;
    if (!path) return [];
    const at = r.poi_photos?.enhanced_path ? r.poi_photos.enhanced_at : null;
    const kind = KINDS.find((k) => k === r.kind);
    const by = r.credit ?? (r.poi_photos ? creditOf(r.poi_photos) : null);
    return [
      {
        id: r.id,
        url: photoSizedUrl(path, 'full', at),
        thumbUrl: photoSizedUrl(path, 'square', at),
        label: r.name ?? (kind ? KIND_LABEL[kind] : ''),
        // How far a landmark is says something of a community; a city's and an
        // area's are its own.
        ...(level === 'community' && r.miles !== null
          ? { distance: `${r.miles.toFixed(1)} mi` }
          : {}),
        ...(by
          ? { credit: { of: r.source === 'fmls' ? 'Listing photo' : 'Google Photo', name: by } }
          : {}),
      },
    ];
  };
  for (const [place, its] of rows) {
    const stills = coverFirst(its).flatMap(stillOf);
    if (stills.length > 0) out.set(place, stills);
  }
  return out;
}

/**
 * What the Explore page shows of them: the cover alone (owner 2026-12-30, of
 * the others: 「可以留在存储里 但是不要留在explore里」). They stand by for when a
 * reviewer takes the cover off.
 */
export const coverPhoto = (stills: readonly Still[]): CommunityPhotoDTO[] =>
  stills.slice(0, 1).map((s) => ({
    id: s.id,
    url: s.url,
    thumbUrl: s.thumbUrl,
    name: s.label,
    ...(s.distance ? { distance: s.distance } : {}),
    ...(s.credit ? { credit: s.credit.name } : {}),
  }));

/** The place a card is of, by its page's slug or its id; null for one with a film, or with no card. */
export async function basicPlace(
  sb: TypedClient,
  level: BasicLevel,
  idOrSlug: string,
): Promise<string | null> {
  const isId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(idOrSlug);
  const { data, error } = await sb
    .from('basic_card_places')
    .select('place_id')
    .eq('level', level)
    .eq(isId ? 'place_id' : 'slug', idOrSlug)
    .limit(1);
  if (error) throw new Error(`basic card places: ${error.message}`);
  return data?.[0]?.place_id ?? null;
}

/** What the homes sold in a community say of it, or null where none were counted. */
export async function readSold(
  sb: TypedClient,
  ids: readonly string[],
): Promise<Map<string, SoldRow>> {
  const { data, error } = await sb
    .from('community_home_facts')
    .select(`community_id, ${SOLD_COLUMNS}`)
    .in('community_id', [...ids]);
  if (error) throw new Error(`community home facts: ${error.message}`);
  return new Map(
    ((data ?? []) as unknown as Array<SoldRow & { community_id: string }>).map((r) => [
      r.community_id,
      r,
    ]),
  );
}
