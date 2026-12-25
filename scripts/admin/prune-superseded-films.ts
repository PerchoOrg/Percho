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
 * Nor a video someone still meets (phase1132; owner 2026-12-22: 「查真实引用
 * 如果0 就删掉」): one a page we serve plays (`apps/web/public`, the demos), one
 * whose frame a buyer's kept taste shows, one watched on a day after it was
 * replaced. With those asked, `--days` may go down to 1: a phone and the
 * site's cache hold a film for less than that. By hand, on his word, down to
 * 0.25 (owner 2026-12-25: 「这一次旧的都清掉」): the site's caches hold an
 * answer for an hour at the most, and what is left is an app open since then.
 *
 * Every night since phase1292 (owner 2026-12-25: 「清」, to clearing what the
 * music swap left and to a daily run), by `com.percho.prune-films.plist` with
 * `--days 1 --apply`. Nobody reads its list first, so three things are asked
 * again: the pages we serve are read from `origin/main` as well as from this
 * checkout, a video goes only if it can be shown to be the render worker's own
 * (`WORKER_FILES`, CLAUDE.md §3.8), and each one is written to the log.
 *
 *   cp scripts/admin/com.percho.prune-films.plist ~/Library/LaunchAgents/
 *   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.percho.prune-films.plist
 *   tail ~/Library/Logs/percho-prune-films.log
 *
 * Dry by default: it prints what it would delete. `--apply` deletes a cut's
 * videos from Stream — the film and the same film without its end card — and
 * then clears them on its row, so nothing is left pointing at a video that is
 * gone. The row itself stays: it is the record of that cut, and `--restore`
 * reads the shots of a community's last twenty (phase1069.14).
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/prune-superseded-films.ts [--apply] [--days 7] [--kind community|city]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { loadStreamRefs } from '@/lib/cleanup/refs';
import { deleteVideo, listVideos } from '@/lib/cloudflare/stream';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { readAllPages } from '@/lib/supabase/paginate';
import { createServiceClient } from '@/lib/supabase/server';
import { z } from 'zod';

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const at = argv.indexOf('--days');
const DAYS = at >= 0 ? Number(argv[at + 1]) : 7;
if (!Number.isFinite(DAYS) || DAYS < 0.25) {
  console.error('--days must be 0.25 or more');
  process.exit(1);
}
const kindAt = argv.indexOf('--kind');
const KIND = kindAt >= 0 ? argv[kindAt + 1] : null;
if (KIND !== null && KIND !== 'community' && KIND !== 'city') {
  console.error('--kind is community or city');
  process.exit(1);
}

interface Row {
  id: string;
  film: string;
  created_at: string;
  cf_stream_uid: string | null;
  body_stream_uid: string | null;
}

const videosOf = (r: Pick<Row, 'cf_stream_uid' | 'body_stream_uid'>): string[] =>
  [...new Set([r.cf_stream_uid, r.body_stream_uid])].filter((u): u is string => !!u);

const UID = /[0-9a-f]{32}/g;

/**
 * What the render worker calls the film it uploads (`process_assembly`). Its
 * id stands in an assembly row, which only the worker writes, and Stream holds
 * it under one of these names: together that is the worker's own. The `scope`
 * stamp `madeByPipeline` reads cannot be asked for — Stream drops the `meta` of
 * a plain upload, and of 1,373 videos on 2026-12-25 not one carried it.
 */
const WORKER_FILES = new Set([
  'tour.mp4',
  'tour_audio.mp4',
  'with-portrait.mp4',
  'with-kept-sound.mp4',
  'body.mp4',
  'whole.mp4',
]);

/**
 * Every Stream id written in a page we serve: in this checkout, and on main as
 * it is now — a page merged since the last pull is served all the same. A fetch
 * that fails stops the run: an old list would offer a film a page plays.
 */
function onServedPages(): Set<string> {
  execFileSync('git', ['fetch', '-q', 'origin', 'main'], { timeout: 120_000 });
  const found = [[], ['origin/main']].map((at) =>
    execFileSync('git', ['grep', '-ohE', '[0-9a-f]{32}', ...at, '--', ':/apps/web/public'], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    }),
  );
  return new Set(found.join('\n').match(UID) ?? []);
}

/** Each video's last day with a view, of the past week, as Stream counts them. */
async function lastWatched(): Promise<Map<string, string>> {
  const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.CLOUDFLARE_STREAM_API_TOKEN}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      query: `{viewer{accounts(filter:{accountTag:"${process.env.CLOUDFLARE_ACCOUNT_ID}"}){streamMinutesViewedAdaptiveGroups(filter:{date_geq:"${from}"},limit:10000,orderBy:[date_DESC]){dimensions{uid date}}}}}`,
    }),
  });
  const answer = z
    .object({
      data: z.object({
        viewer: z.object({
          accounts: z.tuple([
            z.object({
              streamMinutesViewedAdaptiveGroups: z.array(
                z.object({ dimensions: z.object({ uid: z.string(), date: z.string() }) }),
              ),
            }),
          ]),
        }),
      }),
    })
    .parse(await res.json());
  const views = answer.data.viewer.accounts[0].streamMinutesViewedAdaptiveGroups;
  // A list cut short would hide a view, and a hidden view offers its film for deletion.
  if (views.length >= 10_000) throw new Error('viewing figures cut short');
  const last = new Map<string, string>();
  for (const { dimensions: d } of views) {
    if (d.date > (last.get(d.uid) ?? '')) last.set(d.uid, d.date);
  }
  return last;
}

/** The replaced cuts old enough to go. PURE. Rows of any films, any order. */
export function replacedLongAgo(
  rows: Row[],
  now: number,
  days: number,
): Array<Row & { replacedAt: string }> {
  const byFilm = new Map<string, Row[]>();
  for (const r of rows) byFilm.set(r.film, [...(byFilm.get(r.film) ?? []), r]);
  const out: Array<Row & { replacedAt: string }> = [];
  for (const cuts of byFilm.values()) {
    cuts.sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (let i = 1; i < cuts.length; i++) {
      const successor = cuts[i - 1] as Row;
      const cut = cuts[i] as Row;
      if (videosOf(cut).length === 0) continue;
      if (now - Date.parse(successor.created_at) >= days * 86_400_000) {
        out.push({ ...cut, replacedAt: successor.created_at });
      }
    }
  }
  return out;
}

async function main() {
  const sb = createServiceClient();
  const [community, city, refs, watched, tastes, spotlights, videos] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('tour_assemblies')
        .select(
          'id, community_id, created_at, cf_stream_uid, body_stream_uid, audio_from, picture_from, status, agent_film_id',
        )
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('city_tour_assemblies')
        .select(
          'id, city_id, created_at, cf_stream_uid, body_stream_uid, audio_from, picture_from, status',
        )
        .order('id')
        .range(from, to),
    ),
    loadStreamRefs(sb),
    lastWatched(),
    readAllPages((from, to) =>
      sb.from('buyer_tastes').select('state').order('updated_at').range(from, to),
    ),
    readAllPages((from, to) =>
      sb.from('agent_films').select('assembly_id').order('id').range(from, to),
    ),
    listVideos(),
  ]);
  const ours = new Set(
    videos.filter((v) => WORKER_FILES.has(String(v.meta?.name))).map((v) => v.uid),
  );
  const pages = onServedPages();
  const kept = new Set(tastes.flatMap((t) => JSON.stringify(t.state).match(UID) ?? []));
  const pointed = new Set(spotlights.map((f) => f.assembly_id));

  // A cut some queued re-cut is about to take its sound or its picture from.
  const wanted = new Set(
    [...community, ...city]
      .filter((r) => ['held', 'pending', 'processing'].includes(r.status))
      .flatMap((r) => [r.audio_from, r.picture_from].filter((uid) => uid !== null)),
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
      body_stream_uid: r.body_stream_uid,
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
      body_stream_uid: r.body_stream_uid,
    });
    table.set(r.id, 'city_tour_assemblies');
  }

  const old = replacedLongAgo(rows, Date.now(), DAYS).filter(
    (r) => KIND === null || r.film.startsWith(`${KIND}:`),
  );
  // The same video can be held by more than one row; it goes only when every
  // row holding it is in the list.
  const count = (cuts: ReadonlyArray<Pick<Row, 'cf_stream_uid' | 'body_stream_uid'>>) => {
    const n = new Map<string, number>();
    for (const u of cuts.flatMap(videosOf)) n.set(u, (n.get(u) ?? 0) + 1);
    return n;
  };
  const holders = count([...community, ...city]);
  const inList = count(old);

  /** Why a cut's video is still wanted, or null. */
  const wantedFor = (r: (typeof old)[number]): string | null => {
    if (pointed.has(r.id)) return 'a Spotlight plays it';
    for (const uid of videosOf(r)) {
      if (!ours.has(uid)) return 'gone, or not known to be our own';
      if (refs.get(uid) === 'live') return 'on show';
      if (wanted.has(uid)) return 'a re-cut takes its sound';
      if (holders.get(uid) !== inList.get(uid)) return 'another cut holds it';
      if (pages.has(uid)) return 'on a page we serve';
      if (kept.has(uid)) return "in a buyer's kept taste";
      if ((watched.get(uid) ?? '') > r.replacedAt.slice(0, 10)) return 'watched since';
    }
    return null;
  };
  const why = new Map<string, number>();
  const go = old.filter((r) => {
    const reason = wantedFor(r);
    if (reason) why.set(reason, (why.get(reason) ?? 0) + 1);
    return reason === null;
  });

  const films = new Set(go.map((r) => r.film)).size;
  console.log(
    `[${new Date().toISOString()}] ${rows.length} ready cut(s) of ${new Set(rows.map((r) => r.film)).size} film(s); ${old.length} replaced ${DAYS}+ day(s) ago; ${go.length} to delete across ${films} film(s)`,
  );
  for (const [reason, n] of why) console.log(`  ${n} kept: ${reason}`);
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
    const left: string[] = [];
    for (const uid of videosOf(r)) {
      const res = await deleteVideo(uid);
      if (res.ok) {
        deleted += 1;
        console.log(`  deleted ${uid}  ${r.film}  cut ${r.id} of ${r.created_at.slice(0, 10)}`);
      } else {
        left.push(uid);
        console.warn(`  NOT deleted ${uid}: ${res.error}`);
      }
    }
    if (left.length > 0) continue;
    const gone = { cf_stream_uid: null, body_stream_uid: null, video_url: null };
    const { error } =
      table.get(r.id) === 'city_tour_assemblies'
        ? await sb.from('city_tour_assemblies').update(gone).eq('id', r.id)
        : await sb.from('tour_assemblies').update(gone).eq('id', r.id);
    if (error) console.warn(`  ${r.id}: deleted, but its row still names it: ${error.message}`);
  }
  console.log(`${deleted} video(s) deleted from Stream.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
