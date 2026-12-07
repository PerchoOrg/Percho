/**
 * Take a live community film's surplus shop shots out, and nothing else.
 *
 * Owner 2026-12-07, on the films cut before the shop rules (phase660) and the
 * one-store-of-a-chain rule (phase762): the ones that only need shots removed
 * are done without his look, the ones that need a re-order are shown to him.
 * This is the removal.
 *
 *   · Which places go is the plan's own rule, applied to the shipped cut: one
 *     store of a chain (`oneStorePerChain`), then shops down to the film's
 *     allowance (`commercialAllowance` / `capCommercialPois`). Every other shot
 *     stays where it is, as it is.
 *   · A shot whose photo the plan would no longer take — a map, a logo, a
 *     flyer (`isEditorialReject`, by the photo's tags) — goes too: films cut
 *     before a rule was written still carry what it now drops (phase768:
 *     Martin's Landing's site map).
 *   · A narration line spoken only over removed shots is dropped; a line that
 *     names a removed place is said again without it (`lineWithout`, one small
 *     model call a line). If that call fails the film is not queued — a line
 *     naming a shop nobody sees is worse than no change.
 *     `--say <line>=<words>` puts a line written by hand in its place, when the
 *     model's leaves a half sentence or moves a place's detail onto another.
 *   · The worker voices the changed lines only; the rest are stored takes.
 *
 * Check the cut's clips against `photo_clips` before running it for real: a
 * clip file is one per photo and engine across films (see
 * `reassemble-community-tours.ts`).
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/trim-film-shops.ts --slug cardinal-lake --dry
 */
import { createClient } from '@supabase/supabase-js';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(URL, KEY);

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const at = argv.indexOf('--slug');
const SLUG = at >= 0 ? argv[at + 1] : undefined;
/** `--say <line>=<words>`: a line written by hand instead of by the model. */
const SAY = new Map(
  argv.flatMap((a, i) => {
    if (a !== '--say') return [];
    const v = argv[i + 1] ?? '';
    const eq = v.indexOf('=');
    return eq > 0 ? [[Number(v.slice(0, eq)), v.slice(eq + 1)] as const] : [];
  }),
);
if (!SLUG) {
  console.error('Usage: --slug <community-slug> [--dry] [--say <line>=<words>]…');
  process.exit(1);
}

interface Clip {
  photo_id?: string;
  poi_id?: string;
  poi_name?: string;
  bucket?: string;
  [k: string]: unknown;
}

async function main() {
  const { cutWithout, lineWithout, narrationEdits, narrationFor } = await import(
    '../../apps/web/lib/poi/film-recut.js'
  );
  const { COMMERCIAL_BUCKETS, capCommercialPois, commercialAllowance, oneStorePerChain } =
    await import('../../apps/web/lib/poi/tour-steps/photos.js');
  const { isEditorialReject } = await import('../../apps/web/lib/poi/tour-steps/shots.js');

  const { data: community } = await sb
    .from('communities')
    .select('id, name')
    .eq('slug', SLUG)
    .single();
  if (!community) throw new Error(`no community "${SLUG}"`);
  const { data: film } = await sb
    .from('tour_assemblies')
    .select('*')
    .eq('community_id', community.id)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (!film) throw new Error(`no film for "${SLUG}"`);

  const clips = film.ordered_clips as Clip[];
  const outside = [
    ...new Set(clips.filter((c) => c.bucket !== 'amenities').map((c) => c.poi_id ?? '')),
  ].filter(Boolean);
  const { data: links } = await sb
    .from('community_pois')
    .select('poi_id, distance_m')
    .eq('community_id', community.id)
    .in('poi_id', outside);
  const distance = new Map((links ?? []).map((l) => [l.poi_id, l.distance_m as number | null]));
  const name = new Map(clips.map((c) => [c.poi_id ?? '', c.poi_name ?? null]));
  const bucket = new Map(clips.map((c) => [c.poi_id ?? '', c.bucket ?? 'other']));
  const bucketOf = (id: string) => bucket.get(id) ?? 'other';
  const distanceOf = (id: string) => distance.get(id) ?? null;

  const oneEach = oneStorePerChain({
    surrounding: outside,
    nameOf: (id) => name.get(id) ?? null,
    distanceOf,
  });
  const shots = (ids: Set<string>, test: (b: string) => boolean) =>
    clips.filter(
      (c) => c.bucket !== 'amenities' && ids.has(c.poi_id ?? '') && test(c.bucket ?? 'other'),
    ).length;
  const kept1 = new Set(oneEach);
  const allowed = commercialAllowance({
    ownShots: clips.filter((c) => c.bucket === 'amenities').length,
    otherShots: shots(kept1, (b) => !COMMERCIAL_BUCKETS.has(b)),
  });
  const kept = new Set(
    shots(kept1, (b) => COMMERCIAL_BUCKETS.has(b)) > allowed
      ? capCommercialPois({ surrounding: oneEach, bucketOf, distanceOf, max: allowed })
      : oneEach,
  );
  const photoIds = clips.map((c) => c.photo_id ?? '').filter(Boolean);
  const { data: tagged } = await sb.from('poi_photos').select('id, ai_tags').in('id', photoIds);
  const rejectedPhotos = new Set(
    (tagged ?? [])
      .filter((p) => {
        const t = (p.ai_tags ?? {}) as { primary_category?: string; description?: string };
        return isEditorialReject(t);
      })
      .map((p) => p.id as string),
  );
  const removed = new Set(
    clips
      .filter(
        (c) =>
          (c.bucket !== 'amenities' && !kept.has(c.poi_id ?? '')) ||
          rejectedPhotos.has(c.photo_id ?? ''),
      )
      .map((c) => c.photo_id ?? ''),
  );
  if (removed.size === 0) {
    console.log(`${community.name}: nothing to remove`);
    return;
  }

  const { clips: next, to } = cutWithout(clips, removed);
  const segments =
    ((film.narration ?? {}) as { segments?: Array<Record<string, unknown>> }).segments ?? [];
  const edits = narrationEdits(segments, clips, to);
  const rewritten = new Map<number, string>();
  for (const e of edits) {
    if (e.drop) continue;
    const text = String(segments[e.at]?.text ?? '');
    const line = SAY.get(e.at) ?? (await lineWithout(text, e.without));
    if (!line) throw new Error(`line ${e.at} could not be rewritten — not queued`);
    rewritten.set(e.at, line);
  }
  const narration = {
    ...(film.narration as object),
    segments: narrationFor(segments, to, edits, rewritten),
  };

  console.log(`${community.name}: ${clips.length} → ${next.length} shots (allowance ${allowed})`);
  for (const c of clips)
    if (removed.has(c.photo_id ?? ''))
      console.log(
        `  − ${c.bucket}: ${c.poi_name}${rejectedPhotos.has(c.photo_id ?? '') ? ' (map / logo / flyer)' : ''}`,
      );
  for (const e of edits) {
    const was = String(segments[e.at]?.text ?? '');
    console.log(
      e.drop
        ? `  line ${e.at} dropped: "${was}"`
        : `  line ${e.at}${SAY.has(e.at) ? ' (by hand)' : ''}: "${was}"\n     → "${rewritten.get(e.at)}"`,
    );
  }
  if (DRY) return;

  const { data: row, error } = await sb
    .from('tour_assemblies')
    .insert({
      community_id: film.community_id,
      run_id: film.run_id,
      status: 'pending',
      ordered_clips: next,
      photos_dropped: film.photos_dropped,
      narration,
      bgm: film.bgm,
    })
    .select('id')
    .single();
  if (error || !row) throw new Error(error?.message ?? 'no row');
  console.log(`  queued ${row.id} (from ${film.id})`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
