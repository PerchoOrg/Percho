/**
 * Zod schemas for API boundaries.
 *
 * Every Route Handler that accepts a JSON body MUST parse it through one
 * of these schemas. TypeScript types are not runtime checks.
 */
import { z } from 'zod';

// ─── Admin: photo ingest from a community's own site ─────────────
export const CommunityPhotoIngest = z.object({
  // An admin picked this page by hand, so it is trusted to be worth fetching —
  // but the server is the one making the request, so pin the protocol.
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
      message: 'Must be an http(s) URL',
    }),
  // Names the POI the photos hang off ("Aberdeen Pool"), so one community can
  // keep its pool page and its clubhouse page apart in the tour.
  label: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-zA-Z0-9 \-_]+$/, 'Letters, numbers, spaces and hyphens only')
    .default('Amenities'),
});
export type CommunityPhotoIngest = z.infer<typeof CommunityPhotoIngest>;

/**
 * Tick or untick one page in `community_photo_sources`.
 *
 * Only `enabled` is writable. The URL, the label and the origin are all
 * decided by the ingest step or by the paste box; letting a PATCH change them
 * would let a request re-point an already-approved source at another site.
 */
export const CommunityPhotoSourceToggle = z.object({
  id: z.string().uuid(),
  enabled: z.boolean(),
});
export type CommunityPhotoSourceToggle = z.infer<typeof CommunityPhotoSourceToggle>;

/**
 * Pick the voice a community's tour is narrated in.
 *
 * The value is validated against the catalogue at the route, not here: the
 * list lives in `tour-orchestrator/narration.ts` beside the code that uses it,
 * and duplicating thirty voice names into the schema layer would give us two
 * lists to keep in step. Empty string clears the override.
 */
export const CommunityNarrationVoice = z.object({
  voice: z.string().max(40),
});
export type CommunityNarrationVoice = z.infer<typeof CommunityNarrationVoice>;
