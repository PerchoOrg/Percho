/**
 * What a community's page is computed from, kept in the database (phase1306;
 * table `community_page_data`): the place facts of its Safety block, the
 * county's home values, the drive to the nearest highway and the drive to each
 * place of work. One row a community and kind.
 *
 * Until now each was a JSON file under `scripts/admin/data/`, written where
 * the importer ran. The pipeline's `explore` step ran them on the Mac from the
 * reference checkout, nobody committed the result, and by the audit of
 * 2026-12-25 the only current copies were four uncommitted files in one
 * checkout, three to six times the size of git's. A build from any other
 * checkout would have stripped Safety and the highway from live pages, held
 * back only by a guard (`--allow-drop`). Owner, the same day: a step's state
 * is to be in the database (CLAUDE.md §11).
 *
 * The importers keep working the way they did — read everything of a kind,
 * change the communities they were asked for, write — through `openPageData`:
 * `communities` is the old file's map of slug to facts, and `save` writes only
 * the rows that are new or other than they were, and removes those taken out.
 * Two importers at once no longer take turns: each writes its own rows.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { BATCH_IDS, readAllPages, readByIds } from '../supabase/paginate';

// biome-ignore lint/suspicious/noExplicitAny: used by the scripts' untyped client
type Db = SupabaseClient<any>;

export const PAGE_DATA_KINDS = [
  'safety',
  'values',
  'highway',
  'commute',
  'police',
  'visit',
  'shares',
] as const;
export type PageDataKind = (typeof PAGE_DATA_KINDS)[number];

export interface PageData<T> {
  /** Slug → what is kept. Changed in place; `save` writes what changed. */
  communities: Record<string, T>;
  /** Slug → the day its row was last written. */
  asOf: Record<string, string>;
  /** Writes the rows that are new or changed and removes the ones taken out. */
  save(opts?: { asOf?: string }): Promise<{ written: number; removed: number }>;
}

/**
 * What a save has to do: the slugs whose facts are new or other than they
 * were when read, and the slugs that are gone. PURE.
 */
export function changesSince<T>(
  before: Readonly<Record<string, string>>,
  now: Readonly<Record<string, T>>,
): { write: string[]; remove: string[] } {
  const write = Object.keys(now).filter((slug) => before[slug] !== JSON.stringify(now[slug]));
  const remove = Object.keys(before).filter((slug) => !(slug in now));
  return { write: write.sort(), remove: remove.sort() };
}

export async function openPageData<T>(sb: Db, kind: PageDataKind): Promise<PageData<T>> {
  interface Row {
    community_id: string;
    data: T;
    as_of: string;
    communities: { slug: string } | null;
  }
  // An untyped client reads the joined community as a list; it is one row.
  const rows = (await readAllPages((from, to) =>
    sb
      .from('community_page_data')
      .select('community_id, data, as_of, communities(slug)')
      .eq('kind', kind)
      .order('community_id')
      .range(from, to),
  )) as unknown as Row[];
  const ids = new Map<string, string>();
  const before: Record<string, string> = {};
  const communities: Record<string, T> = {};
  const asOf: Record<string, string> = {};
  for (const r of rows) {
    const slug = r.communities?.slug;
    if (!slug) continue;
    ids.set(slug, r.community_id);
    before[slug] = JSON.stringify(r.data);
    communities[slug] = r.data;
    asOf[slug] = r.as_of.slice(0, 10);
  }

  return {
    communities,
    asOf,
    async save(opts = {}) {
      const { write, remove } = changesSince(before, communities);
      const unknown = write.filter((slug) => !ids.has(slug));
      for (let i = 0; i < unknown.length; i += BATCH_IDS) {
        const { data, error } = await sb
          .from('communities')
          .select('id, slug')
          .in('slug', unknown.slice(i, i + BATCH_IDS));
        if (error) throw new Error(`communities: ${error.message}`);
        for (const c of data ?? []) ids.set(c.slug as string, c.id as string);
      }
      const at = opts.asOf ?? new Date().toISOString();
      const upserts = write.flatMap((slug) => {
        const community_id = ids.get(slug);
        return community_id ? [{ community_id, kind, data: communities[slug], as_of: at }] : [];
      });
      for (let i = 0; i < upserts.length; i += 500) {
        const { error } = await sb.from('community_page_data').upsert(upserts.slice(i, i + 500), {
          onConflict: 'community_id,kind',
        });
        if (error) throw new Error(`community_page_data: ${error.message}`);
      }
      const gone = remove.flatMap((slug) => ids.get(slug) ?? []);
      for (let i = 0; i < gone.length; i += BATCH_IDS) {
        const { error } = await sb
          .from('community_page_data')
          .delete()
          .eq('kind', kind)
          .in('community_id', gone.slice(i, i + BATCH_IDS));
        if (error) throw new Error(`community_page_data: ${error.message}`);
      }
      // What was written is what a later save compares with.
      for (const slug of remove) delete before[slug];
      for (const slug of write) {
        if (!ids.has(slug)) continue;
        before[slug] = JSON.stringify(communities[slug]);
        asOf[slug] = at.slice(0, 10);
      }
      return { written: upserts.length, removed: gone.length };
    },
  };
}

/** A community as an importer needs it: where it is. */
export interface PlacedCommunity {
  slug: string;
  state: string;
  lat: number;
  lng: number;
}

/**
 * The communities an importer was asked for, in their order; every one on
 * Percho for `null` (phase1682). One with no point is said and left out.
 */
export async function readPlaced(
  sb: Db,
  slugs: readonly string[] | null,
): Promise<PlacedCommunity[]> {
  const columns = 'slug, state, lat, lng';
  const rows = (await (slugs
    ? readByIds(slugs, (batch, from, to) =>
        sb.from('communities').select(columns).in('slug', batch).order('id').range(from, to),
      )
    : readAllPages((from, to) =>
        sb.from('communities').select(columns).eq('status', 'active').order('id').range(from, to),
      ))) as Array<{
    slug: string;
    state: string;
    lat: number | null;
    lng: number | null;
  }>;
  const placed = new Map(
    rows.flatMap(({ slug, state, lat, lng }) =>
      typeof lat === 'number' && typeof lng === 'number' ? [[slug, { slug, state, lat, lng }]] : [],
    ),
  );
  const wanted = slugs ?? rows.map((r) => r.slug);
  return wanted.flatMap((slug) => {
    const c = placed.get(slug);
    if (!c) console.warn(`  ${slug}: no such community, or it has no point — skipped`);
    return c ?? [];
  });
}
