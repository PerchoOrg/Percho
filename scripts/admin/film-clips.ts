/**
 * What a film cut again today would play instead of its own shots, and the
 * way to have its own made again first (phase1311).
 *
 * A clip row is one per photo and engine, shared by every film that shows the
 * photo. Since phase1311 the render worker keeps each file under what it was
 * rendered from, and a cut plays the kept file of each shot's own engine,
 * move and length (`apps/web/lib/poi/clip-files.ts`). A film cut BEFORE that
 * has no kept file for a shot whose row another film has rendered since: cut
 * again as it stands, that shot comes out with the other film's length and
 * move. On 2026-12-25 that was 3,601 shots of 537 films.
 *
 *   pnpm --filter @percho/web film:clips --slug windward            # one film on show: what would change
 *   pnpm --filter @percho/web film:clips --slug dawsonville-ga --city
 *   pnpm --filter @percho/web film:clips --slug greater-atlanta-ga --area
 *   pnpm --filter @percho/web film:clips --all                      # every film on show, counted
 *   pnpm --filter @percho/web film:clips --slug windward --remake   # its own clips made again
 *
 * Without `--remake` nothing is written. With it, the film's local shots are
 * queued as its cut stores them (`queueShots`): a row is turned back to a kept
 * file where there is one and rendered again where there is not — on this
 * Mac, free. No paid clip is made, no film is cut, and no other film's file
 * is touched: each render is kept under its own name. Cut the film again once
 * the clips are ready (`reassemble-community-tours.ts`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  type CutShot,
  LOCAL_ENGINES,
  driftOfCut,
  keptFilesOf,
  readyClipsOf,
} from '../../apps/web/lib/poi/clip-files.js';
import { OFF_AIR_AT } from '../../apps/web/lib/poi/tour-steps/assemble.js';
import { type ShotToQueue, queueShots } from '../../apps/web/lib/poi/tour-steps/generate.js';

const here = dirname(fileURLToPath(import.meta.url));
const ARGS = process.argv.slice(2);
const flag = (name: string) => {
  const at = ARGS.indexOf(name);
  return at >= 0 ? ARGS[at + 1] : undefined;
};
const SLUG = flag('--slug');
const ALL = ARGS.includes('--all');
const REMAKE = ARGS.includes('--remake');
const KIND = ARGS.includes('--area') ? 'area' : ARGS.includes('--city') ? 'city' : 'community';

for (const p of [join(here, '../../.env.local'), join(here, '../../apps/web/.env.local')]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m?.[1] && !process.env[m[1]]) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

const KINDS = {
  community: { films: 'tour_assemblies', owner: 'community_id', places: 'communities' },
  city: { films: 'city_tour_assemblies', owner: 'city_id', places: 'cities' },
  area: { films: 'metro_area_tour_assemblies', owner: 'metro_area_id', places: 'metro_areas' },
} as const;

interface Film {
  id: string;
  place: string;
  kind: keyof typeof KINDS;
  shots: CutShot[];
}

async function main() {
  if ((!SLUG && !ALL) || (ALL && REMAKE)) {
    console.error(
      'Usage: film:clips --slug <slug> [--city | --area] [--remake]   |   film:clips --all',
    );
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  /** The film a place shows: its newest ready cut on air — an area's is never on air, so its newest. */
  async function filmsOf(kind: keyof typeof KINDS, placeId?: string): Promise<Film[]> {
    const { films, owner } = KINDS[kind];
    const rows: Array<Record<string, unknown>> = [];
    for (let from = 0; ; from += 1000) {
      let q = sb
        .from(films)
        .select(
          `id, ${owner}, created_at, updated_at, ordered_clips${kind === 'community' ? ', agent_film_id' : ''}`,
        )
        .eq('status', 'ready')
        .order('id')
        .range(from, from + 999);
      if (placeId) q = q.eq(owner, placeId);
      const { data, error } = await q;
      if (error) throw new Error(`${films}: ${error.message}`);
      rows.push(...((data ?? []) as unknown as Array<Record<string, unknown>>));
      if ((data ?? []).length < 1000) break;
    }
    const newest = new Map<string, Record<string, unknown>>();
    for (const r of rows) {
      if (r.agent_film_id) continue; // a Spotlight is its agent's
      const offAir = Date.parse(String(r.created_at)) === Date.parse(OFF_AIR_AT);
      if (offAir && kind !== 'area') continue;
      const at = String(kind === 'area' ? r.updated_at : r.created_at);
      const k = String(r[owner]);
      const was = newest.get(k);
      if (!was || String(kind === 'area' ? was.updated_at : was.created_at) < at) newest.set(k, r);
    }
    return [...newest.values()].map((r) => ({
      id: String(r.id),
      place: String(r[owner]),
      kind,
      shots: (Array.isArray(r.ordered_clips) ? r.ordered_clips : []) as CutShot[],
    }));
  }

  let films: Film[] = [];
  if (SLUG) {
    const { data: place } = await sb
      .from(KINDS[KIND].places)
      .select('id, name')
      .eq('slug', SLUG)
      .maybeSingle();
    if (!place) throw new Error(`no ${KIND} "${SLUG}"`);
    films = await filmsOf(KIND, place.id as string);
    if (films.length === 0) throw new Error(`${place.name} has no film`);
  } else {
    films = [...(await filmsOf('community')), ...(await filmsOf('city'))];
  }

  const photos = films.flatMap((f) => f.shots.flatMap((s) => (s.photo_id ? [s.photo_id] : [])));
  const [rows, kept] = await Promise.all([readyClipsOf(sb, photos), keptFilesOf(sb, photos)]);

  let changed = 0;
  let shots = 0;
  let paid = 0;
  for (const f of films) {
    // The worker cuts a city's and an area's film the city's way: a paid clip only where named.
    const drift = driftOfCut(f.shots, rows, kept, f.kind !== 'community');
    if (drift.drifted.length + drift.missing > 0) changed += 1;
    shots += drift.drifted.length;
    paid += drift.nowSeedance;
    if (!SLUG) continue;
    console.log(
      `${SLUG}: ${f.shots.length} shots in the cut ${f.id.slice(0, 8)}; cut again today, ` +
        `${drift.drifted.length} would play another film's length or move` +
        `${drift.missing ? `, ${drift.missing} would be left out (no ready clip)` : ''}` +
        `${drift.nowSeedance ? `, ${drift.nowSeedance} would play a paid clip made since (by rule)` : ''}`,
    );
    for (const d of drift.drifted)
      console.log(
        `  shot ${d.at + 1}  ${d.photo_id.slice(0, 8)}  its own ${d.wants}  the row's ${d.holds}`,
      );

    if (!REMAKE) {
      if (drift.drifted.length > 0)
        console.log('--remake has its own clips made again; nothing is cut');
      continue;
    }
    const own: ShotToQueue[] = f.shots.flatMap((s) =>
      s.photo_id &&
      !s.skipped &&
      typeof s.duration_s === 'number' &&
      LOCAL_ENGINES.includes(s.engine || 'kenburns')
        ? [
            {
              photo_id: s.photo_id,
              engine: s.engine || 'kenburns',
              duration_s: s.duration_s,
              move: s.move ?? null,
              prompt: (s as { prompt?: string | null }).prompt ?? null,
              ai_generated: false,
            },
          ]
        : [],
    );
    // The scripts' client is untyped; the step's is the web's typed one.
    const queued = await queueShots(sb as unknown as Parameters<typeof queueShots>[0], own);
    console.log(
      `  ${queued.kept} turned back to a kept file, ${queued.requeued} being rendered again, ` +
        `${queued.created} made new; cut the film again once they are ready`,
    );
  }
  if (!SLUG)
    console.log(
      `${films.length} films on show: ${changed} would come out changed if cut again today ` +
        `(${shots} shots at another film's length or move; ${paid} more would play a paid clip made since)`,
    );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
