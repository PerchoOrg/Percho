/**
 * Give a film on show other music, and change nothing else (phase1285) — owner
 * 2026-12-25: 「160」, on a plan whose last step was this.
 *
 * Which films: those that play a track out of use (`BgmState.retired`), and
 * those that share one with another film of their city while there is one they
 * need not share. The choice is the plan's own (`chooseBgm`).
 *
 * How: the cut on show is copied — same shots, same lines — with the new track
 * and `picture_from`, the cut itself: the render worker takes its picture as it
 * is and mixes the stored narration over the new music. No model is called.
 * The clips are not joined again, because it would come out another film: one
 * clip serves every film with its photo, and 412 of 458 films had one rendered
 * again since. A film with a new board open is left alone; its next cut chooses
 * for itself.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm exec tsx ../../scripts/admin/swap-film-music.ts [--only slug,…] [--limit N] [--off-air] [--apply]
 *
 * `--off-air` makes the cut for a look and leaves the film on show as it is;
 * `film-review.ts live` puts it on show.
 */
import {
  type FilmMusic,
  readFilmMusic,
  tracksInUse,
  tracksOf,
} from '../../apps/web/lib/bgm/in-use';
import { readBgmState } from '../../apps/web/lib/bgm/state-store';
import { barredTracks } from '../../apps/web/lib/bgm/storage';
import { OFF_AIR_AT, isOffAir } from '../../apps/web/lib/poi/tour-steps/assemble';
import { chooseBgm } from '../../apps/web/lib/poi/tour-steps/plan';
import { CITY_TOUR, COMMUNITY_TOUR } from '../../apps/web/lib/poi/tour-steps/scope';
import type { RunRow } from '../../apps/web/lib/poi/tour-steps/shared';
import { readAllPages } from '../../apps/web/lib/supabase/paginate';
import { createServiceClient } from '../../apps/web/lib/supabase/server';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const ONLY = after('--only')?.split(',');
const LIMIT = Number(after('--limit') ?? Number.POSITIVE_INFINITY);

const typed = createServiceClient();
// biome-ignore lint/suspicious/noExplicitAny: table and columns vary by kind of film
const sb = typed as any;

interface Cut {
  id: string;
  owner: string;
  run_id: string;
  created_at: string;
  bgm: unknown;
  cf_stream_uid: string | null;
  body_stream_uid: string | null;
}
async function main() {
  const barred = barredTracks(await readBgmState());
  const music: FilmMusic[] = await readFilmMusic(typed);
  const planned = new Set(music.filter((m) => !m.shipped).map((m) => m.entity));
  const counts: Record<string, number> = {};
  const count = (what: string) => {
    counts[what] = (counts[what] ?? 0) + 1;
  };
  let queued = 0;

  for (const scope of [COMMUNITY_TOUR, CITY_TOUR]) {
    const city = scope.kind === 'city';
    const cuts = await readAllPages<Cut>((from, to) => {
      const q = sb
        .from(scope.assembliesTable)
        .select(
          `id, owner:${scope.idColumn}, run_id, created_at, bgm, cf_stream_uid, body_stream_uid`,
        )
        .eq('status', 'ready');
      return (city ? q : q.is('agent_film_id', null)).order('id').range(from, to);
    });
    const shown = new Map<string, Cut>();
    for (const c of cuts) {
      if (isOffAir(c.created_at)) continue;
      const cur = shown.get(c.owner);
      if (!cur || Date.parse(c.created_at) > Date.parse(cur.created_at)) shown.set(c.owner, c);
    }
    const names = new Map<string, { name: string; slug: string }>();
    const owners = [...shown.keys()];
    for (let i = 0; i < owners.length; i += 100) {
      const { data } = await sb
        .from(scope.entityTable)
        .select('id, name, slug')
        .in('id', owners.slice(i, i + 100));
      for (const r of data ?? []) names.set(r.id, r);
    }

    for (const cut of shown.values()) {
      const who = names.get(cut.owner);
      if (!who || (ONLY && !ONLY.includes(who.slug))) continue;
      const entity = `${scope.kind} ${cut.owner}`;
      const at = music.find((m) => m.entity === entity && m.shipped);
      const paths = tracksOf(cut.bgm);
      if (!at || paths.length === 0) continue;
      const retired = paths.some((p) => barred.has(p));
      const { near } = tracksInUse(music, at);
      if (!retired && !paths.some((p) => near[p])) {
        count('music is its own');
        continue;
      }
      if (planned.has(entity)) {
        count('has a new cut coming');
        continue;
      }
      const { data: full, error } = await sb
        .from(scope.assembliesTable)
        .select('ordered_clips, photos_dropped, narration')
        .eq('id', cut.id)
        .single();
      if (error) throw new Error(error.message);
      const shots = (full.ordered_clips ?? []) as unknown[];
      const run = { id: cut.run_id, scope, entity_id: cut.owner } as unknown as RunRow;
      const bgm = await chooseBgm(typed, run, shots, music);
      if (!bgm || tracksOf(bgm).join() === paths.join()) {
        count('nothing heard less');
        continue;
      }
      if (queued >= LIMIT) {
        count('over the limit');
        continue;
      }
      queued++;
      count(retired ? 'swap: track out of use' : 'swap: heard in its city');
      music.push({ ...at, at: new Date().toISOString(), paths: tracksOf(bgm) });
      console.log(
        `${who.slug}: ${paths.map((p) => p.split('/')[1]).join(' + ')} → ${tracksOf(bgm)
          .map((p) => p.split('/')[1])
          .join(' + ')}`,
      );
      if (!APPLY) continue;
      const { data: made, error: failed } = await sb
        .from(scope.assembliesTable)
        .insert({
          [scope.idColumn]: cut.owner,
          run_id: cut.run_id,
          status: 'pending',
          ordered_clips: full.ordered_clips,
          photos_dropped: full.photos_dropped,
          narration: full.narration,
          bgm,
          picture_from: cut.body_stream_uid ?? cut.cf_stream_uid,
          ...(args.includes('--off-air') ? { created_at: OFF_AIR_AT } : {}),
        })
        .select('id')
        .single();
      if (failed) throw new Error(`${who.slug}: ${failed.message}`);
      console.log(`  queued ${made.id}`);
    }
  }
  console.log(counts);
  if (!APPLY) console.log('dry run — add --apply');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
