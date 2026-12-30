/**
 * The basic cards as /review lists them (phase1546; owner 2026-12-30: 「上线的分成
 * 基本和视频两种 好管理」): the places with no film on show, each with the
 * photographs, its card's cover first as the app has it; a photograph is made
 * the cover (phase1567), taken off, or put back. Found by
 * `scripts/admin/basic-card-photos.ts`.
 */
import { coverFirst } from '@/lib/basic-cards/photos';
import { photoSizedUrl } from '@/lib/photos/sizes';
import type { Database } from '@/lib/supabase/database.types';
import type { BasicPhotoBody } from '@/lib/zod/film-board';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LEVELS, type Level, type QueueParams } from './queue-view';

type Db = SupabaseClient<Database>;

/** Places a page: each shows three to five photographs. */
export const BASIC_PAGE = 20;

export interface BasicPhoto {
  id: string;
  thumb: string;
  /** What a community's own photograph is of ("entrance"); a landmark has its name. */
  kind: string;
  name: string | null;
  miles: number | null;
  out: boolean;
}

export interface BasicPlace {
  id: string;
  level: Level;
  name: string;
  where: string;
  at: string;
  photos: BasicPhoto[];
}

const OWNER = {
  community: 'community_id',
  city: 'city_id',
  area: 'metro_area_id',
} as const satisfies Record<Level, string>;

/** What a name is looked for by: a letter PostgREST reads as its own may be any or none ("St. Ives" is "St Ives"). PURE. */
export const typedPattern = (name: string): string => `*${name.replace(/[(),."\\*%]+/g, '*')}*`;

/** How many places have a basic card, by level. */
export async function countBasic(sb: Db): Promise<Record<Level, number>> {
  const counts = await Promise.all(
    LEVELS.map(async (level) => {
      const { count, error } = await sb
        .from('basic_card_places')
        .select('place_id', { count: 'exact', head: true })
        .eq('level', level);
      if (error) throw new Error(`basic cards: ${error.message}`);
      return [level, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(counts) as Record<Level, number>;
}

/** One page of them, narrowed to a level and to a name or a city that holds what was typed. */
export async function readBasic(
  sb: Db,
  p: Pick<QueueParams, 'level' | 'name' | 'sort' | 'page'>,
): Promise<{ places: BasicPlace[]; total: number; page: number; pages: number }> {
  const read = (page: number) => {
    let q = sb
      .from('basic_card_places')
      .select('level, place_id, name, city, state, made_at', { count: 'exact' });
    if (p.level) q = q.eq('level', p.level);
    if (p.name) {
      const like = typedPattern(p.name);
      q = q.or(`name.ilike.${like},city.ilike.${like}`);
    }
    return q
      .order('made_at', { ascending: p.sort === 'old' })
      .order('place_id')
      .range((page - 1) * BASIC_PAGE, page * BASIC_PAGE - 1);
  };
  let page = p.page;
  let got = await read(page);
  // A page past the end is refused; the first always is there.
  if (got.error && page > 1) {
    page = 1;
    got = await read(page);
  }
  if (got.error) throw new Error(`basic cards: ${got.error.message}`);
  const rows = got.data ?? [];
  const total = got.count ?? 0;

  const photos = new Map<string, (BasicPhoto & { appeal: unknown; cover_at: string | null })[]>();
  await Promise.all(
    LEVELS.map(async (level) => {
      const ids = rows.flatMap((r) => (r.level === level && r.place_id ? [r.place_id] : []));
      if (ids.length === 0) return;
      const { data, error } = await sb
        .from('basic_card_photos')
        .select(
          'id, community_id, city_id, metro_area_id, kind, name, miles, storage_path, out_at, cover_at, appeal:detail->appeal, poi_photos(storage_path, enhanced_path, enhanced_at)',
        )
        .in(OWNER[level], ids)
        .order('position');
      if (error) throw new Error(`basic card photos: ${error.message}`);
      for (const r of data ?? []) {
        const place = r[OWNER[level]];
        const path = r.storage_path ?? r.poi_photos?.enhanced_path ?? r.poi_photos?.storage_path;
        if (!place || !path) continue;
        const at = r.poi_photos?.enhanced_path ? r.poi_photos.enhanced_at : null;
        const list = photos.get(place) ?? [];
        list.push({
          id: r.id,
          thumb: photoSizedUrl(path, 'frame', at),
          kind: r.kind,
          name: r.name,
          miles: r.miles,
          out: r.out_at !== null,
          appeal: r.appeal,
          cover_at: r.cover_at,
        });
        photos.set(place, list);
      }
    }),
  );
  const inOrder = (id: string): BasicPhoto[] => {
    const all = photos.get(id) ?? [];
    return [...coverFirst(all.filter((x) => !x.out)), ...all.filter((x) => x.out)].map(
      ({ appeal: _appeal, cover_at: _at, ...photo }) => photo,
    );
  };
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / BASIC_PAGE)),
    places: rows.flatMap((r) => {
      const level = LEVELS.find((l) => l === r.level);
      if (!level || !r.place_id || !r.name || !r.made_at) return [];
      return [
        {
          id: r.place_id,
          level,
          name: r.name,
          where: [r.city, r.state].filter(Boolean).join(', '),
          at: r.made_at,
          photos: inOrder(r.place_id),
        },
      ];
    }),
  };
}

/** What a reviewer's tap writes on a photograph. One made the cover is on the card; one taken off is no cover. PURE. */
export function basicPhotoChange(change: BasicPhotoBody, by: string, now: string) {
  if ('cover' in change) return { cover_at: now, cover_by: by, out_at: null, out_by: null };
  return change.out
    ? { out_at: now, out_by: by, cover_at: null, cover_by: null }
    : { out_at: null, out_by: null };
}

/**
 * A photograph made its card's cover, taken off the card, or put back; and
 * which one is the cover after it (none when all are off). Null when there is
 * no such photograph.
 */
export async function changeBasicPhoto(
  sb: Db,
  id: string,
  change: BasicPhotoBody,
  by: string,
): Promise<{ cover: string | null } | null> {
  const { data, error } = await sb
    .from('basic_card_photos')
    .update(basicPhotoChange(change, by, new Date().toISOString()))
    .eq('id', id)
    .select('community_id, city_id, metro_area_id');
  if (error) throw new Error(`basic card photo: ${error.message}`);
  const row = data?.[0];
  const owner = row && LEVELS.map((l) => OWNER[l]).find((column) => row[column]);
  if (!row || !owner) return null;
  const { data: on, error: read } = await sb
    .from('basic_card_photos')
    .select('id, kind, cover_at, appeal:detail->appeal')
    .eq(owner, row[owner] ?? '')
    .is('out_at', null)
    .order('position');
  if (read) throw new Error(`basic card photos: ${read.message}`);
  return { cover: coverFirst(on ?? [])[0]?.id ?? null };
}
