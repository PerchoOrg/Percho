/**
 * Every Cloudflare Stream uid the database still points at, read from all
 * eleven columns that hold one, plus the stalled home-tour runs the cleanup
 * panel offers to close.
 *
 * The `live` / `superseded` split is the whole safety story, so it is spelled
 * out per column rather than inferred: a uid is `live` when something a viewer
 * can reach plays it, and `superseded` only when the sole thing holding it is
 * a tour assembly row that is no longer the current cut for its
 * (listing, surface) pair.
 *
 * Place films are the exception to "a video row holds what plays" (phase615):
 * a community's film and a city's film play from their newest ready assembly
 * directly, so which of THOSE cuts is live is worked out from the assembly
 * rows themselves (`splitFilmCuts`). City assemblies were not read here at
 * all before, and every community cut — the one on show included — was
 * classed `superseded`.
 */

import {
  type FilmCutRow,
  type RefKind,
  buildRefMap,
  splitFilmCuts,
} from '@/lib/cleanup/stream-orphans';
import { readAllPages } from '@/lib/supabase/paginate';
import type { createServiceClient } from '@/lib/supabase/server';

type Db = ReturnType<typeof createServiceClient>;

/** A run that stopped mid-pipeline and has not moved since. */
export type StalledRun = {
  id: string;
  listingId: string;
  status: string;
  updatedAt: string | null;
};

/** Statuses a run can sit in forever without anything noticing. */
const IN_FLIGHT = ['tagging', 'review', 'planning', 'generating', 'assembling'];

const STALLED_AFTER_HOURS = 6;

export async function loadStreamRefs(sb: Db): Promise<Map<string, RefKind>> {
  // Every read is paged: a list cut short at PostgREST's 1000 rows would
  // shrink the live set, and everything it hid would be offered for deletion.
  // readAllPages throws on a failed page for the same reason.
  const [videos, communityVideos, generated, covers, listingAsm, communityAsm, cityAsm] =
    await Promise.all([
      readAllPages((from, to) =>
        sb
          .from('listing_videos')
          .select('cf_video_id, cf_video_id_landscape, cf_video_id_square')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('community_videos').select('cf_video_id').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('generated_videos').select('cf_stream_uid').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('communities')
          .select('cover_video_id')
          .not('cover_video_id', 'is', null)
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('listing_tour_assemblies').select('cf_stream_uid').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('tour_assemblies')
          .select(
            'community_id, agent_film_id, status, created_at, cf_stream_uid, audio_from, picture_from',
          )
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('city_tour_assemblies')
          .select('city_id, status, created_at, cf_stream_uid, audio_from, picture_from')
          .order('id')
          .range(from, to),
      ),
    ]);

  // What people uploaded (phase616): an agent's footage, a buyer's
  // contribution. Always live — an upload is deleted only by the person who
  // made it, through their own screen, never from the cleanup panel. Read one
  // after another: the seven above already share one statement budget.
  const agentMedia = await readAllPages((from, to) =>
    sb
      .from('agent_film_media')
      .select('cf_video_id')
      .not('cf_video_id', 'is', null)
      .order('id')
      .range(from, to),
  );
  const contributions = await readAllPages((from, to) =>
    sb
      .from('community_contribution_media')
      .select('cf_video_id')
      .not('cf_video_id', 'is', null)
      .order('id')
      .range(from, to),
  );
  const footage = await readAllPages((from, to) =>
    sb.from('poi_photos').select('footage').not('footage', 'is', null).order('id').range(from, to),
  );
  // A metro area's cuts (phase1303), in their own table: read like a city's,
  // or the film a reviewer is looking at would be offered for deletion.
  const areaAsm = await readAllPages((from, to) =>
    sb
      .from('metro_area_tour_assemblies')
      .select('metro_area_id, status, created_at, cf_stream_uid, audio_from, picture_from')
      .order('id')
      .range(from, to),
  );

  const live: Array<string | null | undefined> = [];
  for (const m of agentMedia) live.push(m.cf_video_id);
  for (const m of contributions) live.push(m.cf_video_id);
  for (const p of footage) {
    const uid = (p.footage as { cf_video_id?: unknown } | null)?.cf_video_id;
    if (typeof uid === 'string') live.push(uid);
  }
  for (const v of videos) {
    live.push(v.cf_video_id, v.cf_video_id_landscape, v.cf_video_id_square);
  }
  for (const v of communityVideos) live.push(v.cf_video_id);
  for (const g of generated) live.push(g.cf_stream_uid);
  for (const c of covers) live.push(c.cover_video_id);

  const assemblies: Array<string | null | undefined> = [];
  for (const a of listingAsm) assemblies.push(a.cf_stream_uid);

  // Place films: the newest ready cut of each is what plays.
  const cuts: FilmCutRow[] = [
    ...communityAsm.map((a) => ({
      film: a.agent_film_id ? `spotlight:${a.agent_film_id}` : `community:${a.community_id}`,
      status: a.status,
      created_at: a.created_at,
      cf_stream_uid: a.cf_stream_uid,
      audio_from: a.audio_from,
      picture_from: a.picture_from,
    })),
    ...cityAsm.map((a) => ({
      film: `city:${a.city_id}`,
      status: a.status,
      created_at: a.created_at,
      cf_stream_uid: a.cf_stream_uid,
      audio_from: a.audio_from,
      picture_from: a.picture_from,
    })),
    ...areaAsm.map((a) => ({
      film: `area:${a.metro_area_id}`,
      status: a.status,
      created_at: a.created_at,
      cf_stream_uid: a.cf_stream_uid,
      audio_from: a.audio_from,
      picture_from: a.picture_from,
    })),
  ];
  const films = splitFilmCuts(cuts);
  live.push(...films.live);
  assemblies.push(...films.superseded);

  return buildRefMap({ live, assemblies });
}

export async function loadStalledRuns(sb: Db, now = Date.now()): Promise<StalledRun[]> {
  const cutoff = new Date(now - STALLED_AFTER_HOURS * 3_600_000).toISOString();
  const { data, error } = await sb
    .from('listing_tour_runs')
    .select('id, listing_id, status, updated_at')
    .in('status', IN_FLIGHT)
    .lt('updated_at', cutoff)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(`stalled run read failed: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    listingId: r.listing_id,
    status: r.status,
    updatedAt: r.updated_at,
  }));
}
