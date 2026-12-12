/**
 * Delete from Cloudflare Stream the films that were replaced more than 7
 * days ago (phase613; 30 days until phase1015).
 *
 * Every re-cut uploads a new video and leaves the old one on Stream, which
 * bills by stored minute. Owner 2026-12-03, on what a re-cut costs:
 * 「存储旧的视频30天之后删掉」. Cut to 7 days 2026-12-12 (phase1015), with
 * Stream at 837 of 1000 stored minutes after a December of re-cuts: 「7天」.
 *
 * What counts as replaced, narrowly:
 *
 *   · a READY assembly of a community's own film (`agent_film_id` null) or of
 *     a city's film,
 *   · that is not the newest ready one for its film,
 *   · whose successor — the next newer ready assembly — was made at least
 *     7 days ago. The clock starts when the replacement arrived, not when
 *     the old cut was made, so a film is always kept for 7 days after the
 *     one that took its place.
 *
 * Off-air cuts are left out altogether (phase1015). A cut made off air is
 * dated `OFF_AIR_AT` (2026-09-01) until it is put on show, so by its date it
 * looks months old: the first 7-day dry run listed drafts cut that morning,
 * `roswell-ga-preview` among them. A draft waiting for the owner's look is not
 * a replaced film. It is neither deleted here nor counted as a successor.
 *
 * And never, whatever its age: a video anything else still points at
 * (`loadStreamRefs` says `live` — a cover, a community video row, a listing
 * video), one a queued re-cut is about to take its sound from (`audio_from`),
 * or any cut of an agent's Spotlight (a Spotlight names its cut by id and
 * keeps one per voice).
 *
 * Dry by default: it prints what it would delete. `--apply` deletes each
 * video from Stream and then clears `cf_stream_uid` / `video_url` on its row,
 * so nothing is left pointing at a video that is gone. The row itself stays —
 * it is the record of that cut.
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/prune-superseded-films.ts [--apply] [--days 7]
 */
import { loadStreamRefs } from '@/lib/cleanup/refs';
import { deleteVideo } from '@/lib/cloudflare/stream';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { readAllPages } from '@/lib/supabase/paginate';
import { createServiceClient } from '@/lib/supabase/server';

const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const at = argv.indexOf('--days');
const DAYS = at >= 0 ? Number(argv[at + 1]) : 7;
if (!Number.isFinite(DAYS) || DAYS < 7) {
  console.error('--days must be 7 or more');
  process.exit(1);
}

interface Row {
  id: string;
  film: string;
  created_at: string;
  cf_stream_uid: string | null;
}

/** The replaced cuts old enough to go. PURE. Rows of any films, any order. */
export function replacedLongAgo(rows: Row[], now: number, days: number): Row[] {
  const byFilm = new Map<string, Row[]>();
  for (const r of rows) byFilm.set(r.film, [...(byFilm.get(r.film) ?? []), r]);
  const out: Row[] = [];
  for (const cuts of byFilm.values()) {
    cuts.sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (let i = 1; i < cuts.length; i++) {
      const successor = cuts[i - 1] as Row;
      const cut = cuts[i] as Row;
      if (!cut.cf_stream_uid) continue;
      if (now - Date.parse(successor.created_at) >= days * 86_400_000) out.push(cut);
    }
  }
  return out;
}

async function main() {
  const sb = createServiceClient();
  const [community, city, refs] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('tour_assemblies')
        .select('id, community_id, created_at, cf_stream_uid, audio_from, status, agent_film_id')
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('city_tour_assemblies')
        .select('id, city_id, created_at, cf_stream_uid, audio_from, status')
        .order('id')
        .range(from, to),
    ),
    loadStreamRefs(sb),
  ]);

  // A cut some queued re-cut is about to take its sound from.
  const wanted = new Set(
    [...community, ...city]
      .filter((r) => r.audio_from && ['held', 'pending', 'processing'].includes(r.status))
      .map((r) => r.audio_from as string),
  );

  const table = new Map<string, 'tour_assemblies' | 'city_tour_assemblies'>();
  const rows: Row[] = [];
  for (const r of community) {
    if (r.status !== 'ready' || r.agent_film_id || isOffAir(r.created_at)) continue;
    rows.push({
      id: r.id,
      film: `community:${r.community_id}`,
      created_at: r.created_at,
      cf_stream_uid: r.cf_stream_uid,
    });
    table.set(r.id, 'tour_assemblies');
  }
  for (const r of city) {
    if (r.status !== 'ready' || isOffAir(r.created_at)) continue;
    rows.push({
      id: r.id,
      film: `city:${r.city_id}`,
      created_at: r.created_at,
      cf_stream_uid: r.cf_stream_uid,
    });
    table.set(r.id, 'city_tour_assemblies');
  }

  const old = replacedLongAgo(rows, Date.now(), DAYS);
  // The same video can be held by more than one row; it goes only when every
  // row holding it is in the list.
  const holders = new Map<string, number>();
  for (const r of [...community, ...city]) {
    if (r.cf_stream_uid) holders.set(r.cf_stream_uid, (holders.get(r.cf_stream_uid) ?? 0) + 1);
  }
  const inList = new Map<string, number>();
  for (const r of old)
    inList.set(r.cf_stream_uid as string, (inList.get(r.cf_stream_uid as string) ?? 0) + 1);

  const go = old.filter((r) => {
    const uid = r.cf_stream_uid as string;
    if (refs.get(uid) === 'live') return false;
    if (wanted.has(uid)) return false;
    return holders.get(uid) === inList.get(uid);
  });

  const films = new Set(go.map((r) => r.film)).size;
  console.log(
    `${rows.length} ready cut(s) of ${new Set(rows.map((r) => r.film)).size} film(s); ${old.length} replaced ${DAYS}+ days ago; ${go.length} to delete across ${films} film(s) (${old.length - go.length} kept: still pointed at)`,
  );
  if (!APPLY) {
    for (const r of go.slice(0, 20))
      console.log(
        `  would delete ${r.cf_stream_uid}  ${r.film}  cut of ${r.created_at.slice(0, 10)}`,
      );
    if (go.length > 20) console.log(`  … and ${go.length - 20} more`);
    console.log('Dry: nothing deleted. Add --apply to delete.');
    return;
  }

  let deleted = 0;
  for (const r of go) {
    const uid = r.cf_stream_uid as string;
    const res = await deleteVideo(uid);
    if (!res.ok) {
      console.warn(`  NOT deleted ${uid}: ${res.error}`);
      continue;
    }
    const t = table.get(r.id) as 'tour_assemblies' | 'city_tour_assemblies';
    const { error } =
      t === 'city_tour_assemblies'
        ? await sb
            .from('city_tour_assemblies')
            .update({ cf_stream_uid: null, video_url: null })
            .eq('id', r.id)
        : await sb
            .from('tour_assemblies')
            .update({ cf_stream_uid: null, video_url: null })
            .eq('id', r.id);
    if (error) console.warn(`  deleted ${uid} but its row still names it: ${error.message}`);
    deleted += 1;
  }
  console.log(`${deleted} video(s) deleted from Stream.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
