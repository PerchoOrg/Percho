/**
 * Hero videos for the mobile feed, and WHICH video belongs on which card.
 *
 * ── The bug this file exists to prevent ─────────────────────────────────────
 *
 * Owner, on device (2026-07-27): "我看到这两条房子的视频了 第一帧是房子 后面变成了
 * community的照片了".
 *
 * Exactly right, and the cause is content semantics, not playback. An earlier
 * version of this module treated every `generated_videos` row with a
 * `listing_id` as that listing's hero. But those rows are **NEARBY / POI**
 * videos: `scope = 'listing_intent_bucket'` means "things around this home,
 * grouped by intent" (`outdoor`, `schools`, `dining`, `shopping`,
 * `daily_errands`…), and their frames come from **`poi_photos`** — Google Places
 * imagery of parks, schools and shops. Verified: all 15 ready rows have
 * `input_photo_ids` with **zero** overlap with `listing_photos`; the first id on
 * the 5122 Lower Creek video resolves to a `nature_preserve` POI.
 *
 * So the card opened on the listing's own cover photo and then cut to the
 * neighbourhood — a listing card advertising a nature preserve.
 *
 * ── The rule now ────────────────────────────────────────────────────────────
 *
 *   LISTING hero  ← `listing_videos` (`kind = 'walkthrough'`, "Home tour").
 *                   These are the only videos actually built from the home's own
 *                   photos. In production they are LANDSCAPE only
 *                   (`cf_video_id` is NULL on every row, `cf_video_id_landscape`
 *                   is set), which is fine now that the card letterboxes
 *                   landscape media properly (`apps/mobile/lib/media/fit.ts`).
 *   COMMUNITY hero ← `tour_assemblies` with `status = 'ready'`, and nothing
 *                   else (owner 2026-12-02). The older bucket videos
 *                   (`generated_videos`) and AI tours (`ai_tour_videos`) used
 *                   to play where a community had no ready assembly, so a
 *                   withdrawn film was replaced by whatever older one was
 *                   left — Apremont - Highcroft's August AI tour (phase530).
 *
 * `listing_intent_bucket` rows are deliberately NOT used as any card's hero.
 * They are legitimate content — the "Nearby" rail on web `/browse` — but they
 * belong to a listing's *surroundings*, not to the listing.
 */

import { filmSubtitles } from '@/lib/feed/film-subtitles';
import { photoCredits } from '@/lib/feed/photo-credits';
import { type TourSegment, filmSeconds, tourSegments } from '@/lib/feed/tour-segments';
import { mobileVideoUid } from '@/lib/feed/video-uid';
import { readAllPages } from '@/lib/supabase/paginate';
import { type TypedClient, createServiceClient } from '@/lib/supabase/server';
import type { FilmSubtitle } from '@percho/shared/subtitles';

const CF_STREAM_BASE = 'https://videodelivery.net';

/** HLS manifest for a Cloudflare Stream uid. */
export function streamManifestUrl(uid: string): string {
  return `${CF_STREAM_BASE}/${uid}/manifest/video.m3u8`;
}

/** Poster frame, used when a listing has video but no usable photo. */
export function streamPosterUrl(uid: string): string {
  return `${CF_STREAM_BASE}/${uid}/thumbnails/thumbnail.jpg?time=1s`;
}

/** The same frame for a row's photograph, 76×56 on the phone (phase1612). */
export const streamPosterSmallUrl = (uid: string): string =>
  `${streamPosterUrl(uid)}&width=240&height=180&fit=crop`;

/** The frame a film shows `seconds` in. */
export const streamFrameUrl = (uid: string, seconds: number): string =>
  `${CF_STREAM_BASE}/${uid}/thumbnails/thumbnail.jpg?time=${seconds}s`;

/**
 * The film's opening frame — what a feed card shows while its film loads, so
 * the picture does not change when the film starts (owner, 2026-12-16, on
 * Chestnut Hill: the cover showed first, then a different first shot).
 */
export function streamFirstFrameUrl(uid: string): string {
  return `${CF_STREAM_BASE}/${uid}/thumbnails/thumbnail.jpg?time=0s`;
}

type ListingVideoRow = {
  listing_id: string;
  cf_video_id: string | null;
  cf_video_id_landscape: string | null;
  cf_video_id_square: string | null;
  sort_order: number | null;
};

/** A `tour_assemblies` row: a community's film plus the shot list it was cut from. */
export type AssemblyRow = {
  community_id: string | null;
  cf_stream_uid: string | null;
  /** The same film without its end card (phase678); null on older cuts. */
  body_stream_uid?: string | null;
  created_at: string;
  id?: string;
  ordered_clips: unknown;
  /** `narration.cues`, the subtitles of what was said (phase990), read alone. */
  cues?: unknown;
  /** Set when an agent's Spotlight was cut from it (phase440). */
  agent_film_id: string | null;
  /** The agent's talking portrait is burned into it (phase475). */
  portrait?: boolean | null;
};

export interface HeroVideoIndex {
  /** listing id → stream uid of that home's OWN tour. */
  byListing: Map<string, string>;
  /** community id → stream uid of that neighbourhood's video. */
  byCommunity: Map<string, string>;
  /**
   * community id → the same film without its end card, and its bar
   * (phase678) — for a card that draws its own last page. Only where the cut
   * has one.
   */
  bodyByCommunity: Map<string, { uid: string; segments: TourSegment[] }>;
  /**
   * community id → one entry per PLACE in that neighbourhood's film, for the
   * card's dashed progress bar.
   *
   * Read from the assembly whose uid actually WON above. A community whose
   * assembly has no usable shot list is absent here and the card draws a plain
   * bar — we must not invent a structure for it.
   */
  segmentsByCommunity: Map<string, TourSegment[]>;
  /**
   * community id → the places in its film that are named after it, "White
   * Columns Golf Course": what the score reads of a film (phase1593). Only
   * where the films' words were not asked for; with them, read the segments.
   */
  ownPlacesByCommunity: Map<string, string[]>;
  /**
   * community id → how long the film `byCommunity` names runs, in seconds
   * (phase1071), from the same row's shot list. Absent where that cannot be
   * read.
   */
  secondsByCommunity: Map<string, number>;
  /**
   * community id → the subtitles of the film `byCommunity` names (phase990),
   * read from the same row. Percho's own films only, and only those voiced
   * since — or backfilled with — the cues.
   */
  subtitlesByCommunity: Map<string, FilmSubtitle[]>;
  /**
   * community id → who took each Google photo the film shows, timed as the
   * subtitles are (phase1067, `photo-credits.ts`). Absent when it shows none.
   */
  creditsByCommunity: Map<string, FilmSubtitle[]>;
  /**
   * community id → the agent's Spotlight (`agent_films.id`) its film is, when
   * the community has no film of Percho's own (phase442). Absent for every
   * community whose film is Percho's.
   */
  agentFilmByCommunity: Map<string, string>;
  /**
   * Communities whose playing cut has the agent's talking portrait burned in
   * at the top right (phase498): the card moves the agent's tag below it.
   */
  portraitCommunities: Set<string>;
  /**
   * community id → every film it has (phase515, owner: 「同一个小区可以允许多个
   * 视频 包括平台的」): Percho's own first, then each agent's Spotlight, the
   * earliest live first. The community page lists them; the feed card still
   * plays the one `byCommunity` names.
   */
  filmsByCommunity: Map<string, CommunityFilm[]>;
}

/** One of a community's films, as `filmsByCommunity` lists it. */
export type CommunityFilm = {
  uid: string;
  segments: TourSegment[];
  /** Null for Percho's own film. */
  agentFilmId: string | null;
  portrait: boolean;
};

/** The cuts that play somewhere, newest first, without their shot lists (`fetchFilmCuts`). */
export interface FilmCuts {
  rows: AssemblyRow[];
  /** Spotlight id → since when it is live. */
  liveAt: Map<string, string | null>;
}

/**
 * Which cut every community plays, and each Spotlight's.
 *
 * From `community_cuts_in_use` (phase1590), which holds Percho's newest cut of
 * each community and no other: read off `tour_assemblies`, this took every
 * ready cut there is, a page after another — 3,187 rows on 2026-12-31 for 889
 * films, 600 more after each batch of retellings. A step of its own so that
 * the feed can ask for the communities beside the shot lists, not after them.
 *
 * Null when the cuts cannot be read: a film is an enhancement, not the card.
 */
export async function fetchFilmCuts(
  supabase: TypedClient,
  communityIds?: readonly string[],
): Promise<FilmCuts | null> {
  const readCuts = (from: number, to: number) => {
    const cuts = supabase
      .from('community_cuts_in_use')
      .select(
        'id, community_id, cf_stream_uid, body_stream_uid, created_at, agent_film_id, portrait',
      );
    return (communityIds ? cuts.in('community_id', communityIds) : cuts)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to);
  };
  const [cuts, spotlights] = await Promise.all([
    readAllPages(readCuts).catch((err: unknown) => {
      console.warn('[films] cuts unavailable:', err instanceof Error ? err.message : err);
      return null;
    }),
    // Every Spotlight's switch and the cut it points at: one switched off plays
    // nowhere (phase451), and one that is on plays only its pointed cut — it
    // keeps a cut in each voice and switches between them (phase471).
    supabase
      .from('agent_films')
      .select('id, active, status, assembly_id, live_at'),
  ]);
  if (!cuts) return null;
  const playing = playingCuts(spotlights.data ?? []);
  return {
    rows: (cuts as Omit<AssemblyRow, 'ordered_clips'>[])
      .map((r) => ({ ...r, ordered_clips: null }))
      .filter((r) => !r.agent_film_id || playing.get(r.agent_film_id) === r.id),
    liveAt: new Map((spotlights.data ?? []).map((f) => [f.id, f.live_at] as const)),
  };
}

/** The communities those cuts give a film, in the order `byCommunity` holds them. PURE. */
export const filmedCommunityIds = (cuts: FilmCuts | null): string[] =>
  cuts ? [...pickCommunityAssemblies(cuts.rows).keys()] : [];

/**
 * Hero video per listing and per community, from the two correct sources.
 */
export async function fetchVerticalVideos(
  /**
   * Route handlers pass `createUncachedServiceClient()` (phase312): through
   * Next's fetch cache this read kept answering with the film a community had
   * when the query first ran — Northbrooke's re-cut reached the feed while its
   * community page kept the old one. The default serves `unstable_cache`
   * callers, whose own TTL bounds the staleness.
   */
  supabase: TypedClient = createServiceClient(),
  /**
   * These communities' films only (phase775): an Explore page waited ~2 s on a
   * read of every ready assembly on the site — clip lists and all — and the
   * segment joins for every film, to pick one community's. The rule that picks
   * is the same code. Homes' own films are read only when `listings` asks.
   */
  only?: { communityIds: readonly string[]; listings?: boolean },
  /** The cuts, where the caller has asked for them already (the feed). */
  asked: Promise<FilmCuts | null> = fetchFilmCuts(supabase, only?.communityIds),
  /**
   * False: which film each plays, and nothing of what is drawn over it — the
   * segments, subtitles, credits and seconds are empty, and the places that are
   * a community's own are read by name (phase1593).
   */
  words = true,
): Promise<HeroVideoIndex> {
  const [listingRes, cuts] = await Promise.all([
    only && !only.listings
      ? Promise.resolve({ data: [] as ListingVideoRow[], error: null })
      : supabase
          .from('listing_videos')
          .select('listing_id, cf_video_id, cf_video_id_landscape, cf_video_id_square, sort_order')
          .eq('status', 'ready')
          .eq('kind', 'walkthrough')
          // NO approval gate: a finished render goes live on iOS and web
          // immediately (owner 2026-08-03 — the manual approve step was removed).
          // `status='ready'` (set by the worker / CF webhook) is the only gate.
          .order('sort_order', { ascending: true }),
    // Owner 2026-08-17: the assembled community tour (ffmpeg concat of the
    // Selected Photos clips) IS the community's video. Owner 2026-12-02: a
    // ready one is the only video a community plays.
    asked,
  ]);

  const byListing = new Map<string, string>();
  const byCommunity = new Map<string, string>();
  const bodyByCommunity = new Map<string, { uid: string; segments: TourSegment[] }>();
  const segmentsByCommunity = new Map<string, TourSegment[]>();
  const secondsByCommunity = new Map<string, number>();
  const ownPlacesByCommunity = new Map<string, string[]>();
  const subtitlesByCommunity = new Map<string, FilmSubtitle[]>();
  const creditsByCommunity = new Map<string, FilmSubtitle[]>();

  // A video is an enhancement, not the card. A failed read must not take the
  // whole feed down — the cards still render with photos.
  if (!listingRes.error) {
    for (const row of (listingRes.data ?? []) as ListingVideoRow[]) {
      // 2026-07-28: SQUARE first. The feed card's media block is 1:1, so a 1:1
      // render lands in it with nothing cropped and nothing letterboxed. Falls
      // back to portrait, then landscape, so listings without a square render
      // keep playing (the card just letterboxes them as before).
      // 2026-08-03: same chain, now in `lib/feed/video-uid.ts` so web and mobile
      // preferences live next to each other and adding a column touches one file.
      const uid = mobileVideoUid(row) ?? undefined;
      if (!uid) continue;
      if (!byListing.has(row.listing_id)) byListing.set(row.listing_id, uid);
    }
  }

  // Percho's own cut wins over an agent's Spotlight however new the Spotlight
  // is (phase442): an agent's film is the community's film only where Percho
  // has none (owner's rule, phase426). Until phase442 the newest assembly won
  // whoever made it, so one agent's upload would have replaced a live film.
  let agentFilmByCommunity = new Map<string, string>();
  const portraitCommunities = new Set<string>();
  const filmsByCommunity = new Map<string, CommunityFilm[]>();
  if (cuts) {
    const { liveAt } = cuts;
    // Shot lists and subtitles are read for the cuts that play only (phase1050).
    const [playable, own] = words
      ? [await withShotLists(supabase, cuts.rows), null]
      : [cuts.rows, await ownPlacesByCut(supabase, only?.communityIds)];
    const won = pickCommunityAssemblies(playable);
    for (const [communityId, row] of won) {
      // Percho's film is its cut without the card wherever it has one (phase812):
      // every surface plays it and ends there. A Spotlight keeps its agent's card.
      const body = !row.agentFilmId && row.bodyUid ? row.bodyUid : null;
      byCommunity.set(communityId, body ?? row.uid);
      if (body) {
        bodyByCommunity.set(communityId, {
          uid: body,
          segments: tourSegments(row.orderedClips, undefined, true),
        });
      }
      // Read from the SAME row that won. Taking the structure from one
      // assembly and the uid from another would dash a film against a
      // different film's shot list.
      const segments = tourSegments(row.orderedClips, undefined, body !== null);
      if (segments.length > 0) segmentsByCommunity.set(communityId, segments);
      const seconds = filmSeconds(row.orderedClips, body !== null);
      if (seconds !== null) secondsByCommunity.set(communityId, seconds);
      const subtitles = row.agentFilmId
        ? []
        : filmSubtitles(row.cues, row.orderedClips, body !== null);
      if (subtitles.length > 0) subtitlesByCommunity.set(communityId, subtitles);
      const credits = photoCredits(row.orderedClips, body !== null);
      if (credits.length > 0) creditsByCommunity.set(communityId, credits);
      if (row.portrait) portraitCommunities.add(communityId);
      const places = own?.get(row.uid);
      if (places) ownPlacesByCommunity.set(communityId, places);
    }
    agentFilmByCommunity = new Map(
      [...won].flatMap(([id, row]) => (row.agentFilmId ? [[id, row.agentFilmId] as const] : [])),
    );
    // For a page. Every film's at once was one request naming every filmed
    // community, refused since there are over 600 of them; a feed's card draws
    // no category (phase1590).
    if (only) await fillSegmentBuckets(supabase, segmentsByCommunity);

    for (const [communityId, rows] of listCommunityFilms(playable, liveAt)) {
      filmsByCommunity.set(
        communityId,
        rows.map((row) => ({
          uid: (!row.agent_film_id && row.body_stream_uid) || (row.cf_stream_uid as string),
          segments: tourSegments(
            row.ordered_clips,
            undefined,
            !row.agent_film_id && !!row.body_stream_uid,
          ),
          agentFilmId: row.agent_film_id,
          portrait: row.portrait === true,
        })),
      );
    }
    // Only a community with more than one film is listed anywhere, so only
    // those pay for the bucket join.
    const several = new Map(
      [...filmsByCommunity]
        .filter(([, films]) => films.length > 1)
        .map(([id, films]) => [id, films.flatMap((f) => f.segments)] as const),
    );
    if (only) await fillSegmentBuckets(supabase, several);
  }

  return {
    byListing,
    byCommunity,
    bodyByCommunity,
    segmentsByCommunity,
    ownPlacesByCommunity,
    secondsByCommunity,
    subtitlesByCommunity,
    creditsByCommunity,
    agentFilmByCommunity,
    portraitCommunities,
    filmsByCommunity,
  };
}

/**
 * The assembly each community plays: its newest ready cut of Percho's own,
 * else its newest agent's Spotlight (phase442). `rows` arrive newest-first.
 */
export function pickCommunityAssemblies(rows: readonly AssemblyRow[]): Map<
  string,
  {
    uid: string;
    bodyUid: string | null;
    orderedClips: unknown;
    cues: unknown;
    agentFilmId: string | null;
    portrait: boolean;
  }
> {
  const won = new Map<
    string,
    {
      uid: string;
      bodyUid: string | null;
      orderedClips: unknown;
      cues: unknown;
      agentFilmId: string | null;
      portrait: boolean;
    }
  >();
  for (const row of [
    ...rows.filter((r) => !r.agent_film_id),
    ...rows.filter((r) => r.agent_film_id),
  ]) {
    if (!row.cf_stream_uid || !row.community_id || won.has(row.community_id)) continue;
    won.set(row.community_id, {
      uid: row.cf_stream_uid,
      bodyUid: row.body_stream_uid ?? null,
      orderedClips: row.ordered_clips,
      cues: row.cues ?? null,
      agentFilmId: row.agent_film_id,
      portrait: row.portrait === true,
    });
  }
  return won;
}

/**
 * The cut each Spotlight plays to buyers: the one it points at, once Percho
 * has published it and while its agent has it switched on.
 *
 * `live` is the gate (phase556). Cuts are now made without anyone asking
 * (`scripts/admin/run-spotlights.ts`), and a ready cut of a `submitted`
 * Spotlight used to play the moment it rendered — the community's film, where
 * Percho had none, before anyone had watched it (phase435, phase555).
 */
export function playingCuts(
  spotlights: ReadonlyArray<{
    id: string;
    active: boolean;
    status: string;
    assembly_id: string | null;
  }>,
): Map<string, string | null> {
  return new Map(
    spotlights.map((f) => [f.id, f.active && f.status === 'live' ? f.assembly_id : null] as const),
  );
}

/**
 * Every film each community has (phase515): its newest cut of Percho's own,
 * then each Spotlight's playing cut, the earliest live Spotlight first.
 * `rows` arrive newest-first and already hold only playable cuts.
 */
export function listCommunityFilms(
  rows: readonly AssemblyRow[],
  liveAt: ReadonlyMap<string, string | null>,
): Map<string, AssemblyRow[]> {
  const when = (r: AssemblyRow) =>
    (r.agent_film_id ? liveAt.get(r.agent_film_id) : null) ?? r.created_at;
  const out = new Map<string, AssemblyRow[]>();
  const usable = rows.filter((r) => r.cf_stream_uid && r.community_id);
  for (const row of [
    ...usable.filter((r) => !r.agent_film_id),
    ...usable.filter((r) => r.agent_film_id).sort((a, b) => when(a).localeCompare(when(b))),
  ]) {
    const films = out.get(row.community_id as string) ?? [];
    // One film of Percho's own (the newest), one per Spotlight.
    if (films.some((f) => f.agent_film_id === row.agent_film_id)) continue;
    out.set(row.community_id as string, [...films, row]);
  }
  return out;
}

/**
 * `rows` with their shot lists and subtitles (phase1050), read by id, in
 * order. Of a shot, what `tourSegments` and `photoCredits` read of it: the view
 * leaves out the pipeline's own fields. A failed read leaves a film without its bar and subtitles: it still
 * plays.
 */
async function withShotLists(
  supabase: TypedClient,
  rows: readonly AssemblyRow[],
): Promise<AssemblyRow[]> {
  const ids = rows.flatMap((r) => (r.id ? [r.id] : []));
  const chunks: string[][] = [];
  // 100 ids keep the request's URL under ~4 KB.
  for (let at = 0; at < ids.length; at += 100) chunks.push(ids.slice(at, at + 100));
  const reads = await Promise.all(
    chunks.map((chunk) =>
      supabase.from('community_cut_shots').select('id, ordered_clips, cues').in('id', chunk),
    ),
  );
  const byId = new Map<string, { ordered_clips: unknown; cues: unknown }>();
  for (const { data, error } of reads) {
    if (error) console.warn('[films] shot lists unavailable:', error.message);
    for (const r of (data ?? []) as { id: string; ordered_clips: unknown; cues: unknown }[]) {
      byId.set(r.id, r);
    }
  }
  return rows.map((r) => {
    const got = r.id ? byId.get(r.id) : undefined;
    return got ? { ...r, ordered_clips: got.ordered_clips, cues: got.cues } : r;
  });
}

/**
 * The places named after their community in each film, by its Stream id. A
 * failed read leaves the score without what the films show.
 */
async function ownPlacesByCut(
  supabase: TypedClient,
  communityIds?: readonly string[],
): Promise<Map<string, string[]>> {
  const rows = await readAllPages((from, to) => {
    const places = supabase.from('community_own_places').select('id, cf_stream_uid, names');
    return (communityIds ? places.in('community_id', communityIds) : places)
      .order('id')
      .range(from, to);
  }).catch((err: unknown) => {
    console.warn('[films] own places unavailable:', err instanceof Error ? err.message : err);
    return [];
  });
  return new Map(
    rows.flatMap((r) => (r.cf_stream_uid && r.names ? [[r.cf_stream_uid, r.names] as const] : [])),
  );
}

/**
 * Attach `community_pois.intent_bucket` to every segment that has a `poiId`.
 *
 * The community page's jump strip groups the film by CATEGORY rather than by
 * place name (owner 2026-09-05), and only this table knows a place's category:
 * Ken Burns assemblies write a `bucket` onto each clip, Seedance ones do not.
 * Measured 2026-09-05, the join resolves 9/9 and 12/12 of the two live tours'
 * places, so a clip's own `bucket` is only the fallback.
 *
 * One query for the communities asked for: a page's one, or a city's.
 * Mutates in place: a failed read leaves the segments as they were, and the
 * strip falls back to the un-grouped film — never an empty strip.
 */
async function fillSegmentBuckets(
  supabase: TypedClient,
  segmentsByCommunity: Map<string, TourSegment[]>,
): Promise<void> {
  const communityIds = [...segmentsByCommunity.keys()];
  if (communityIds.length === 0) return;

  const { data, error } = (await supabase
    .from('community_pois')
    .select('community_id, poi_id, intent_bucket')
    .in('community_id', communityIds)) as {
    data: { community_id: string; poi_id: string; intent_bucket: string }[] | null;
    error: unknown;
  };
  if (error || !data) return;

  const bucketByKey = new Map<string, string>();
  for (const row of data) {
    bucketByKey.set(`${row.community_id}:${row.poi_id}`, row.intent_bucket);
  }
  for (const [communityId, segments] of segmentsByCommunity) {
    for (const seg of segments) {
      if (!seg.poiId) continue;
      const bucket = bucketByKey.get(`${communityId}:${seg.poiId}`);
      if (bucket) seg.bucket = bucket;
    }
  }
}

/** Listing ids that have a hero tour, for the dev `videoFirst` fetch. */
export async function fetchVerticalVideoListingIds(): Promise<string[]> {
  const { byListing } = await fetchVerticalVideos();
  return [...byListing.keys()];
}

/**
 * Community ids that have a hero video, for the dev `videoFirst` fetch.
 *
 * The community half of the same problem the listing function above solves: the
 * community pool is a `name`-ordered page, and the only community with a ready
 * video (Ashley Crossing) is ~280th alphabetically, so it is never inside
 * `offset=0, limit=12`. Reordering that page hoists nothing. The route uses
 * these ids to fetch the rows directly — see `fetchCommunityPoolByIds`.
 */
export async function fetchVerticalVideoCommunityIds(
  supabase: TypedClient = createServiceClient(),
): Promise<string[]> {
  return filmedCommunityIds(await fetchFilmCuts(supabase));
}
