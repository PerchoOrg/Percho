/**
 * Zod schema for POST /api/mobile/community-request (phase507) — "Request
 * this community" under an empty search. The words are folded exactly as
 * the search folded them, so a request reads the same as its `search_log`
 * rows.
 */
import { z } from 'zod';
import { mobileSearchQuerySchema } from './mobile-search';

export const mobileCommunityRequestSchema = z.object({
  installId: z.string().uuid(),
  q: mobileSearchQuerySchema,
});

export type MobileCommunityRequest = z.infer<typeof mobileCommunityRequestSchema>;
