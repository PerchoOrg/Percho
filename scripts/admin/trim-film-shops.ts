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
 *   · `--keep-line-time` (phase789): a line that lost shots gets back the time
 *     it needs to be said, never more than it had — its remaining local shots
 *     are lengthened (to MAX_SHOT_S at most;
 *     a Seedance clip is never re-made) and re-rendered before the cut is
 *     queued. Without it a line left over one short shot ran past its place
 *     and the last lines of six films were dropped. The rows' previous state
 *     is written to `--save <file>` so they can be put back.
 *   · `--from <assembly>`: cut from that Percho film of the community instead
 *     of the newest — to redo a trim from the film it was made from (an off-air
 *     cut too: one with an old `created_at`).
 *   · `--drop <photo>`: take that shot out as well (an id or its first eight).
 *
 * A clip row is one per photo and engine across films. The shots that stay
 * are checked (phase1311, `lib/poi/clip-files.ts`): one whose row another
 * film has rendered since, its own file never kept, would come out at that
 * film's length or move — the run says so and queues nothing, until
 * `pnpm film:clips --slug <slug> --remake` has had the film's own made again
 * (`--as-it-comes` cuts it regardless).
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
const fromAt = argv.indexOf('--from');
const FROM = fromAt >= 0 ? argv[fromAt + 1] : undefined;
const KEEP_LINE_TIME = argv.includes('--keep-line-time');
/** `--as-it-comes`: cut even where a shot that stays would play another film's clip (phase1311). */
const AS_IT_COMES = argv.includes('--as-it-comes');
/** `--drop <photo>`: a shot he asked to take out (phase805: a gym screen, a blurred aerial). */
/** `--off-air`: queue the cut dated before the live one, so it never plays until moved (phase792's way). */
const OFF_AIR = argv.includes('--off-air');
const DROP = new Set(argv.flatMap((a, i) => (a === '--drop' ? [argv[i + 1] ?? ''] : [])));
const saveAt = argv.indexOf('--save');
const SAVE = saveAt >= 0 ? argv[saveAt + 1] : undefined;
/** The longest a lengthened shot may run. */
const MAX_SHOT_S = 6;
const XFADE_S = 0.5;
/** The pause the worker keeps after a line. */
const LINE_GAP_S = 0.4;
/** A line not voiced yet: the house voices say a short line at under two words a second. */
const NEW_LINE_WORDS_PER_S = 1.8;

/**
 * How long a line is said, in seconds: its stored take (`narration_line_path`
 * in the worker — voice and words), read off the WAV header; a line not voiced
 * yet, from its words.
 */
async function lineSeconds(voice: string, text: string): Promise<number> {
  const words = text.split(/\s+/).filter(Boolean).join(' ');
  const { createHash } = await import('node:crypto');
  const digest = createHash('sha256').update(`${voice}\n${words}`).digest('hex').slice(0, 40);
  const { data } = await sb.storage
    .from('clip-renders')
    .download(`narration/${voice}/${digest}.wav`);
  if (data) {
    const b = Buffer.from(await data.arrayBuffer());
    const at = b.indexOf('data');
    const rate = b.readUInt32LE(28); // bytes per second
    if (at > 0 && rate > 0) return b.readUInt32LE(at + 4) / rate;
  }
  return words.split(' ').length / NEW_LINE_WORDS_PER_S;
}
if (!SLUG) {
  console.error(
    'Usage: --slug <community-slug> [--dry] [--say <line>=<words>]… [--from <assembly>] [--drop <photo>]… [--off-air] [--keep-line-time [--save <file>]]',
  );
  process.exit(1);
}

interface Clip {
  photo_id?: string;
  poi_id?: string;
  poi_name?: string;
  bucket?: string;
  engine?: string;
  move?: unknown;
  duration_s?: unknown;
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
  const films = sb
    .from('tour_assemblies')
    .select('*')
    .eq('community_id', community.id)
    .eq('status', 'ready')
    .is('agent_film_id', null);
  const { data: film } = await (FROM
    ? films.eq('id', FROM)
    : films.order('created_at', { ascending: false }).limit(1)
  ).single();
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
          rejectedPhotos.has(c.photo_id ?? '') ||
          [...DROP].some((d) => d && (c.photo_id ?? '').startsWith(d)),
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
  /** A line the model said again, not one written by hand. */
  let asked = false;
  for (const e of edits) {
    if (e.drop) continue;
    const text = String(segments[e.at]?.text ?? '');
    const line = SAY.get(e.at) ?? (await lineWithout(text, e.without));
    if (!line) throw new Error(`line ${e.at} could not be rewritten — not queued`);
    if (!SAY.has(e.at)) asked = true;
    rewritten.set(e.at, line);
  }
  // `--say` on a line the cut leaves alone replaces it too: a line can describe
  // a dropped own shot without naming a place the edits tie to it (Beacon's
  // "townhome streets under construction").
  for (const [at, words] of SAY) if (!rewritten.has(at)) rewritten.set(at, words);
  const narration = {
    ...(film.narration as object),
    segments: narrationFor(segments, to, edits, rewritten),
  };

  // A line keeps the time it needs: its remaining local shots take up what its
  // removed shots held (less their crossfades), only as far as the line's own
  // words need, each to MAX_SHOT_S.
  const lengthened: Array<{ photo_id: string; engine: string; move: unknown; duration_s: number }> =
    [];
  if (KEEP_LINE_TIME) {
    const ids = [...new Set(next.map((c) => c.photo_id ?? ''))].filter(Boolean);
    const { data: ai } = await sb
      .from('photo_clips')
      .select('photo_id')
      .in('photo_id', ids)
      .eq('engine', 'seedance')
      .eq('status', 'ready');
    // The worker plays a ready Seedance clip whatever the shot names (AI-first).
    const fixed = new Set((ai ?? []).map((r) => r.photo_id as string));
    const secs = (c: Clip) => Number(c.duration_s ?? 0);
    const voice = String((film.narration as { voice?: string } | null)?.voice ?? 'Kore');
    // The old line each new one came from, in `narrationFor`'s own order.
    const dropped = new Set(edits.filter((e) => e.drop).map((e) => e.at));
    const from = segments.flatMap((o, at) => {
      if (dropped.has(at)) return [];
      if (typeof o.startClip !== 'number') return [at];
      const end = Number(o.endClip ?? o.startClip);
      return to.slice(o.startClip, end + 1).some((i) => i !== -1) ? [at] : [];
    });
    const newSegs = narration.segments as Array<Record<string, unknown>>;
    for (const [k, seg] of newSegs.entries()) {
      const old = segments[from[k] ?? -1];
      if (!old || typeof seg.startClip !== 'number' || typeof old.startClip !== 'number') continue;
      const oldRange = clips.slice(old.startClip, Number(old.endClip ?? old.startClip) + 1);
      const newRange = next.slice(seg.startClip, Number(seg.endClip ?? seg.startClip) + 1);
      // As much as the line needs to be said — never more than it had. A shop
      // stays a garnish: a 2 s Publix becomes as long as its sentence, not 6 s.
      const said = await lineSeconds(voice, String(seg.text ?? ''));
      const has = newRange.reduce((a, c) => a + secs(c), 0) - XFADE_S * (newRange.length - 1);
      let short = Math.min(
        oldRange.reduce((a, c) => a + secs(c), 0) -
          newRange.reduce((a, c) => a + secs(c), 0) -
          XFADE_S * (oldRange.length - newRange.length),
        said + LINE_GAP_S - has,
      );
      for (const c of newRange) {
        if (short <= 0.05) break;
        if (c.engine === 'seedance' || fixed.has(c.photo_id ?? '')) continue;
        const add = Math.min(short, MAX_SHOT_S - secs(c));
        if (add <= 0.05) continue;
        c.duration_s = Math.round((secs(c) + add) * 10) / 10;
        short -= add;
        lengthened.push({
          photo_id: c.photo_id ?? '',
          engine: String(c.engine),
          move: c.move,
          duration_s: c.duration_s as number,
        });
      }
    }
  }

  console.log(`${community.name}: ${clips.length} → ${next.length} shots (allowance ${allowed})`);
  for (const l of lengthened) {
    const c = next.find((x) => x.photo_id === l.photo_id);
    console.log(`  ↔ ${c?.poi_name}: ${l.engine} → ${l.duration_s} s`);
  }
  for (const c of clips)
    if (removed.has(c.photo_id ?? ''))
      console.log(
        `  − ${c.bucket}: ${c.poi_name}${rejectedPhotos.has(c.photo_id ?? '') ? ' (a photo the plan drops: food, an interior, a logo, a flyer, a map)' : ''}`,
      );
  for (const e of edits) {
    const was = String(segments[e.at]?.text ?? '');
    console.log(
      e.drop
        ? `  line ${e.at} dropped: "${was}"`
        : `  line ${e.at}${SAY.has(e.at) ? ' (by hand)' : ''}: "${was}"\n     → "${rewritten.get(e.at)}"`,
    );
  }
  for (const [at, words] of SAY)
    if (!edits.some((e) => e.at === at))
      console.log(
        `  line ${at} (by hand): "${String(segments[at]?.text ?? '')}"\n     → "${words}"`,
      );
  // The shots that stay play their own clips, or the cut is not this film
  // with shots removed (phase1311). The lengthened ones are rendered below.
  {
    const { driftOfCut, keptFilesOf, readyClipsOf } = await import(
      '../../apps/web/lib/poi/clip-files.js'
    );
    const stay = next.filter((c) => !lengthened.some((l) => l.photo_id === c.photo_id));
    const ids = stay.flatMap((c) => (c.photo_id ? [c.photo_id] : []));
    const { drifted } = driftOfCut(
      stay as Array<{ photo_id?: string; engine?: string; move?: string; duration_s?: number }>,
      await readyClipsOf(sb, ids),
      await keptFilesOf(sb, ids),
      false,
    );
    if (drifted.length > 0) {
      console.log(
        `  ${drifted.length} shot(s) that stay would play another film's length or move ` +
          `(${drifted.map((d) => d.photo_id.slice(0, 8)).join(', ')}): ` +
          `pnpm --filter @percho/web film:clips --slug ${SLUG} --remake first`,
      );
      if (!DRY && !AS_IT_COMES)
        throw new Error('not queued — have its own clips made again, or pass --as-it-comes');
    }
  }
  if (DRY) return;

  if (lengthened.length > 0) {
    const rows: Array<Record<string, unknown>> = [];
    for (const l of lengthened) {
      const { data: r } = await sb
        .from('photo_clips')
        .select('id, duration_s, move, render_key')
        .eq('photo_id', l.photo_id)
        .eq('engine', l.engine)
        .single();
      if (!r) throw new Error(`no ${l.engine} clip for ${l.photo_id} — not queued`);
      rows.push(r);
      const key = String(r.render_key ?? '')
        .replace(/\|d=[^|]*/, `|d=${l.duration_s.toFixed(2)}`)
        .replace(/\|m=[^|]*/, `|m=${String(l.move)}`);
      const { error: e } = await sb
        .from('photo_clips')
        .update({
          duration_s: l.duration_s,
          move: l.move as string,
          render_key: key,
          status: 'pending',
          error: null,
        })
        .eq('id', r.id);
      if (e) throw new Error(e.message);
    }
    if (SAVE) {
      const { appendFileSync } = await import('node:fs');
      for (const r of rows) appendFileSync(SAVE, `${JSON.stringify(r)}\n`);
    }
    // The assembly skips a clip that is not ready, so the cut waits for them.
    const ids = rows.map((r) => r.id as string);
    for (let i = 0; ; i++) {
      const { data: st } = await sb.from('photo_clips').select('status').in('id', ids);
      if ((st ?? []).every((r) => r.status === 'ready')) break;
      if ((st ?? []).some((r) => r.status === 'failed') || i > 120)
        throw new Error('a lengthened clip did not render — not queued');
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  const { data: row, error } = await sb
    .from('tour_assemblies')
    .insert({
      community_id: film.community_id,
      run_id: film.run_id,
      status: 'pending',
      ordered_clips: next,
      ...(OFF_AIR ? { created_at: '2026-09-01T00:00:00Z' } : {}),
      photos_dropped: film.photos_dropped,
      narration,
      bgm: film.bgm,
    })
    .select('id')
    .single();
  if (error || !row) throw new Error(error?.message ?? 'no row');
  console.log(`  queued ${row.id} (from ${film.id})`);
  // Which wording said the film's lines again without a place (`content_stamps`, phase1310).
  if (asked) {
    const { stamp } = await import('../../apps/web/lib/content/stamps.js');
    await stamp(sb, { level: 'community', placeId: film.community_id, runId: film.run_id }, [
      'lines.without',
    ]);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
