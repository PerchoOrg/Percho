/**
 * Zod schema for POST /api/mobile/community-request (phase507) — "Request
 * this community" under an empty search. The words are folded exactly as
 * the search folded them, so a request reads the same as its `search_log`
 * rows.
 *
 * What the requester said about the place rides along (phase625): the
 * community they picked from the search's candidates, or — when it was
 * none of them — the point they put the pin on. Never both.
 */
import { z } from 'zod';
import { mobileSearchQuerySchema } from './mobile-search';

export const mobileCommunityRequestSchema = z
  .object({
    installId: z.string().uuid(),
    q: mobileSearchQuerySchema,
    communityId: z.string().uuid().optional(),
    pin: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .optional(),
  })
  .refine((r) => !(r.communityId && r.pin), 'a community or a pin, not both');

export type MobileCommunityRequest = z.infer<typeof mobileCommunityRequestSchema>;
