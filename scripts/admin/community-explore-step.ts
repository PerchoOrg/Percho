/**
 * The pipeline's `explore` step (phase527): everything a filmed community's
 * Explore page and feed card are built from, then the check that it is all
 * there. It runs BEFORE `assemble`, so a film whose page is incomplete is
 * never cut and never reaches the feed.
 *
 * Owner 2026-12-02: 「要在管线里加一道explore page步骤 而不是每次单独跑」. Until
 * then the card data was four commands a person (or the batch's last lines)
 * had to remember; the first thirty-film batch skipped them and shipped pages
 * with one link and no Safety.
 *
 * What it does, for one community:
 *   1. `community:values`, `:highway`, `:safety`, `:commute` — what the page
 *      is computed from (`:commute` since phase1095: the drive to each place
 *      of work, which Search's "Close to work" finds communities by)
 *   2. the pages it links out to, looked up where the tables have none for
 *      its city or county (`find-links.ts`, phase1499), then
 *      `community:profile --apply`
 *   3. a cover from one of the film's own shots when the community has none,
 *      or only the one it was imported with
 *   4. `exploreIssues` — a blocking issue fails the step
 *
 * 2 and 4 alone are the `page` step (`runPage`, phase1306): the page written
 * again from what is kept — after its facts were asked anew, say — with no
 * importer run and no film touched. A change to a page part redoes the page,
 * never the film (CLAUDE.md §11).
 *
 * What the importers find is kept in the database (`community_page_data`),
 * a row a community, so parallel tours no longer take turns: until phase1306
 * it was four shared JSON files and a lock directory. A county whose parcel
 * service refuses (`community:values`, Gwinnett since 2026-12-02) costs the
 * estimate, which the check reports as a warning, not the page.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type CityLimits, cityToCarry } from '../../apps/web/lib/communities/city-of-point.js';
import { storeMark } from '../../apps/web/lib/communities/cover-mark.js';
import {
  type CoverPhotoTags,
  type CoverShot,
  coverStands,
  isImportedCover,
  pickCoverPhotoId,
} from '../../apps/web/lib/communities/cover-pick.js';
import { exploreIssues } from '../../apps/web/lib/communities/explore-audit.js';
import { factsAsked } from '../../apps/web/lib/communities/facts-ask.js';
import { ensurePlaceLinks } from '../../apps/web/lib/communities/find-links.js';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web');
function script(name: string, args: string[]): { ok: boolean; tail: string } {
  const r = spawnSync('pnpm', ['--silent', name, ...args], { cwd: WEB, encoding: 'utf8' });
  const lines = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n');
  return {
    ok: r.status === 0,
    tail: lines
      // Not where it was thrown, nor the brackets an error's causes are printed in.
      .filter((l) => !/^\s+at /.test(l) && !/^[\s\]}]+$/.test(l))
      .slice(-2)
      .join(' '),
  };
}

/** Copy one photo, byte for byte, into the public covers bucket, its map mark beside it; its new path. */
export async function coverFromPhoto(
  sb: SupabaseClient,
  communityId: string,
  photoId: string,
): Promise<{ path: string } | { error: string }> {
  const { data: p } = await sb
    .from('poi_photos')
    .select('storage_path, enhanced_path')
    .eq('id', photoId)
    .single();
  const src = (p?.enhanced_path ?? p?.storage_path) as string | null | undefined;
  if (!src) return { error: 'photo has no file' };
  const { data: blob, error: dl } = await sb.storage.from('listing-photos').download(src);
  if (dl || !blob) return { error: `download failed: ${dl?.message}` };
  const ext = (src.split('.').pop() ?? 'jpg').toLowerCase();
  const path = `${communityId}/${crypto.randomUUID()}.${ext}`;
  const { error: up } = await sb.storage.from('community-covers').upload(path, blob, {
    contentType: blob.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
  });
  if (up) return { error: `upload failed: ${up.message}` };
  // The map does without it, a little later.
  const noMark = await storeMark(sb, path, await blob.arrayBuffer());
  if (noMark) console.warn(`no map mark for ${path}: ${noMark}`);
  return { path };
}

/** The one of a film's shots `pickCoverPhotoId` takes for the cover. */
async function pickOf(sb: SupabaseClient, shots: readonly CoverShot[]): Promise<string | null> {
  const ids = shots
    .filter((s) => s.bucket === 'amenities')
    .map((s) => s.photo_id)
    .filter((id): id is string => Boolean(id));
  const tags = new Map<string, CoverPhotoTags>();
  if (ids.length > 0) {
    const { data } = await sb.from('poi_photos').select('id, curator_tags, ai_tags').in('id', ids);
    for (const p of data ?? []) {
      tags.set(p.id as string, {
        ...(p.curator_tags as CoverPhotoTags | null),
        primary_category: (p.ai_tags as CoverPhotoTags | null)?.primary_category,
      });
    }
  }
  return pickCoverPhotoId(shots, (id) => tags.get(id));
}

/** The shots of a run, and the one taken for the cover. */
export async function coverPick(
  sb: SupabaseClient,
  runId: string,
): Promise<{ shots: CoverShot[]; pick: string | null }> {
  const { data: runRow } = await sb
    .from('community_tour_runs')
    .select('step_results')
    .eq('id', runId)
    .single();
  const shots =
    (runRow?.step_results as { photos?: { shots?: CoverShot[] } } | undefined)?.photos?.shots ?? [];
  return { shots, pick: await pickOf(sb, shots) };
}

/**
 * Whether a cover is a photograph of this film. A cover is a copy, and a file
 * and its copy have the same fingerprint in Storage.
 */
export async function coverInFilm(
  sb: SupabaseClient,
  cover: string,
  film: readonly CoverShot[],
): Promise<boolean> {
  const ids = film.map((s) => s.photo_id).filter((id): id is string => Boolean(id));
  const { data } = await sb.from('poi_photos').select('storage_path, enhanced_path').in('id', ids);
  const files = (data ?? [])
    .flatMap((p) => [p.enhanced_path, p.storage_path])
    .filter((f): f is string => Boolean(f));
  const print = async (bucket: string, path: string) =>
    (await sb.storage.from(bucket).info(path)).data?.etag;
  const [own, ...theirs] = await Promise.all([
    print('community-covers', cover),
    ...files.map((f) => print('listing-photos', f)),
  ]);
  return coverStands(own, theirs);
}

/**
 * The cover follows the film (phase1588): once a community's film is on show,
 * a cover that is none of its photographs is chosen again from them. Until
 * then the copy of a photograph that was refused, or taken out of the film for
 * showing another place, stayed on the community's card. Returns what was
 * done, or null when the cover stands.
 */
export async function coverFollowsFilm(
  sb: SupabaseClient,
  communityId: string,
  film: readonly CoverShot[],
): Promise<string | null> {
  const { data: c } = await sb
    .from('communities')
    .select('cover_storage_path')
    .eq('id', communityId)
    .single();
  const cover = c?.cover_storage_path as string | null | undefined;
  if (!cover || (await coverInFilm(sb, cover, film))) return null;
  const pick = await pickOf(sb, film);
  if (!pick) return null;
  const copied = await coverFromPhoto(sb, communityId, pick);
  if ('error' in copied) return copied.error;
  const { error } = await sb
    .from('communities')
    .update({ cover_storage_path: copied.path })
    .eq('id', communityId)
    .eq('cover_storage_path', cover);
  return error ? error.message : `${cover} -> ${copied.path}`;
}

/**
 * One of the film's own shots becomes the cover when the community has none
 * (the feed skips a coverless row) or only its imported one — which shot is
 * `pickCoverPhotoId`'s call.
 */
export async function ensureCover(sb: SupabaseClient, communityId: string): Promise<string> {
  const { data: c } = await sb
    .from('communities')
    .select('cover_storage_path')
    .eq('id', communityId)
    .single();
  const old = c?.cover_storage_path ?? null;
  if (old && !isImportedCover(old)) return 'already has one';
  const { data: runRow } = await sb
    .from('community_tour_runs')
    .select('id')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  const { pick } = runRow ? await coverPick(sb, runRow.id as string) : { pick: null };
  if (!pick) return 'no shots';
  const copied = await coverFromPhoto(sb, communityId, pick);
  if ('error' in copied) return copied.error;
  const set = sb
    .from('communities')
    .update({ cover_storage_path: copied.path })
    .eq('id', communityId);
  await (old ? set.eq('cover_storage_path', old) : set.is('cover_storage_path', null));
  return copied.path;
}

export type ExploreResult =
  | { links: number; warnings: string[] }
  | { error: 'explore_incomplete'; message: string };

export async function runExplore(sb: SupabaseClient, slug: string): Promise<ExploreResult> {
  const notes: string[] = [];
  // The city on the card is the one the community is inside (phase1034),
  // set before the page's links and figures are read from it.
  {
    const { data: row } = await sb
      .from('communities')
      .select('id, city, lat, lng')
      .eq('slug', slug)
      .single();
    const { data: limits } = await sb.from('cities').select('name, boundary');
    if (row) {
      const city = cityToCarry(row, (limits ?? []) as CityLimits[]);
      if (city && city !== row.city) {
        await sb.from('communities').update({ city }).eq('id', row.id);
        notes.push(`city ${row.city ?? '—'} → ${city} (inside its limits)`);
      }
    }
  }
  for (const name of [
    'community:values',
    'community:highway',
    'community:safety',
    'community:commute',
    'community:police',
  ]) {
    const r = script(name, [slug]);
    if (!r.ok) notes.push(`${name} failed: ${r.tail.slice(0, 120)}`);
  }
  return runPage(sb, slug, { notes, cover: true });
}

/**
 * The page written again from what is kept, and the check that it is all
 * there. `cover`: also give the community a cover from its film when it has
 * none of its own (the `explore` step's; a page written again leaves it).
 */
export async function runPage(
  sb: SupabaseClient,
  slug: string,
  { notes = [], cover = false }: { notes?: string[]; cover?: boolean } = {},
): Promise<ExploreResult> {
  // Told, not held: a page without them is whole but for a few links. Georgia's
  // only, as every site a community's page links to is addressed.
  const { data: at } = await sb
    .from('communities')
    .select('id, city, county, state')
    .eq('slug', slug)
    .single();
  if (at?.state === 'GA')
    await ensurePlaceLinks(
      sb,
      { level: 'community', placeId: at.id as string },
      { name: at.city, county: at.county },
    ).then(
      ({ said }) => notes.push(...said),
      (err: Error) => notes.push(`links not looked up: ${err.message}`),
    );

  const applied = script('community:profile', [slug, '--apply']);
  if (!applied.ok)
    return { error: 'explore_incomplete', message: `community:profile failed: ${applied.tail}` };

  const { data: c } = await sb
    .from('communities')
    .select('id, name, city, cover_storage_path, profile')
    .eq('slug', slug)
    .single();
  if (!c) return { error: 'explore_incomplete', message: `no community "${slug}"` };
  if (cover && (!c.cover_storage_path || isImportedCover(c.cover_storage_path as string))) {
    const made = await ensureCover(sb, c.id as string);
    if (/failed|no shots|no file/.test(made)) notes.push(`cover: ${made}`);
    else c.cover_storage_path = made;
  }
  // A page that prints no facts is held unless the place was asked for them
  // alone (phase1307): the `facts` step runs before this one.
  const { blocking, warnings } = exploreIssues(c as Parameters<typeof exploreIssues>[0], {
    factsAsked: await factsAsked(sb, 'community', c.id as string),
  });
  if (blocking.length > 0)
    return { error: 'explore_incomplete', message: [...blocking, ...notes].join('; ') };
  const links = (c.profile as { links?: unknown[] } | null)?.links?.length ?? 0;
  return { links, warnings: [...warnings, ...notes] };
}
