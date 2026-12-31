/**
 * Zod schema for the v3 mobile feed pool endpoint (`/api/mobile/feed`).
 *
 * Per CLAUDE.md §3.4 all route input is validated. This endpoint is
 * unauthenticated and buyer-facing (05 §5.1: no signup wall), so the query
 * string is the entire attack surface — `stage` in particular selects which
 * listing gate applies, and a coerced-garbage stage must never fall through to
 * the unlocked branch.
 */

import { z } from 'zod';

/**
 * `stage` is the §0.2 funnel stage. Unparseable input falls back to 0, the
 * most restrictive stage — failing closed, so a malformed request can never
 * unlock listings it should not see.
 */
const feedPoolQuerySchema = z.object({
  stage: z.coerce.number().int().min(0).max(4).catch(0),
  offset: z.coerce.number().int().min(0).catch(0),
  limit: z.coerce.number().int().min(1).max(40).catch(12),
  /** Dev-only: restrict listings to those with a playable video. */
  videosOnly: z
    .enum(['0', '1'])
    .catch('0')
    .transform((v) => v === '1'),
  /**
   * Dev-only: put listings that HAVE a 9:16 video first.
   *
   * Separate from `videosOnly` on purpose. `videosOnly` drops every photo-only
   * listing, which hides the §0.7 "no video is a first-class state" path and so
   * cannot be used to test the real deck. `videoFirst` keeps the whole pool and
   * only reorders it, which is what "put the video cards up front so I can test
   * playback" actually needs (owner, 2026-07-27).
   */
  videoFirst: z
    .enum(['0', '1'])
    .catch('0')
    .transform((v) => v === '1'),
  /**
   * `words=0`: without what is drawn over each film, its places, subtitles and
   * photographers (phase1593). The app asks for a film's as it is about to
   * play (`/api/mobile/film/<uid>`); an app from before gets every film's.
   */
  words: z
    .enum(['0', '1'])
    .catch('1')
    .transform((v) => v === '1'),
  /**
   * `places=0`: the homes alone, no community, city or metro area (phase1597).
   * The app reads the filmed homes beside the feed, and got every filmed place
   * a second time with them.
   */
  places: z
    .enum(['0', '1'])
    .catch('1')
    .transform((v) => v === '1'),
  /**
   * Stage 3 returns listing previews tied to communities the buyer already
   * liked (§0.2). Those ids live on the device, so the client sends them.
   * Capped at 50 to bound the filter.
   */
  likedCommunityIds: z
    .string()
    .optional()
    .catch(undefined)
    .transform((raw) =>
      (raw ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[0-9a-f-]{36}$/i.test(s))
        .slice(0, 50),
    ),
  /**
   * Cities of those liked communities — the stage-3 fallback join key, since
   * `listings.community_id` is almost entirely unpopulated. Also scopes the
   * community pool so Stage 3 follows Stage 2's narrowing instead of undoing
   * it. Letters/spaces/hyphens/apostrophes only, so this can never smuggle
   * PostgREST filter syntax into the `in.()` list.
   */
  cities: z
    .string()
    .optional()
    .catch(undefined)
    .transform((raw) =>
      (raw ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 60 && /^[A-Za-z' -]+$/.test(s))
        .slice(0, 20),
    ),
  /**
   * FOCUS the pool on one city (phase404): a `city_geo_units` id,
   * `city:suwanee-ga`. Unlike `cities` this is the buyer's own choice after
   * liking the city, and it narrows everything — the city's communities and
   * the homes in it, nothing else. See `lib/feed/pool-focus.ts`.
   *
   * Anything that is not an id reads as "no focus"; an id we do not have is
   * the route's to refuse (an empty pool, never the whole one).
   */
  city: z
    .string()
    .regex(/^city:[a-z0-9-]{1,80}$/)
    .optional()
    .catch(undefined),
  /**
   * FOCUS the pool on one community, by slug: the homes in it. Wins over
   * `city` when both are sent, being the narrower of the two.
   */
  community: z
    .string()
    .regex(/^[a-z0-9-]{1,120}$/)
    .optional()
    .catch(undefined),
});

export type FeedPoolQuery = z.infer<typeof feedPoolQuerySchema>;

export function parseFeedPoolQuery(url: URL): FeedPoolQuery {
  return feedPoolQuerySchema.parse({
    stage: url.searchParams.get('stage') ?? 0,
    offset: url.searchParams.get('offset') ?? 0,
    limit: url.searchParams.get('limit') ?? 12,
    videosOnly: url.searchParams.get('videosOnly') ?? '0',
    videoFirst: url.searchParams.get('videoFirst') ?? '0',
    words: url.searchParams.get('words') ?? '1',
    places: url.searchParams.get('places') ?? '1',
    likedCommunityIds: url.searchParams.get('likedCommunityIds') ?? undefined,
    cities: url.searchParams.get('cities') ?? undefined,
    city: url.searchParams.get('city') ?? undefined,
    community: url.searchParams.get('community') ?? undefined,
  });
}
