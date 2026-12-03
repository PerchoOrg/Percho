/**
 * Request bodies of `/api/mobile/contributions` (phase516) — a user's photos
 * and videos of a community, material for Percho's own video of it.
 *
 * The items, their limits and the rights line are an agent's (`MediaAdd`):
 * one upload path, one set of rules. Added here: which community (when the
 * app knows), or which city (a city's Explore page, phase646), the search
 * words it came from, and the name to show — null when the user chose none.
 */
import { MediaAdd } from '@/lib/zod/agent-films';
import { mobileSearchQuerySchema } from '@/lib/zod/mobile-search';
import { z } from 'zod';

export const ContributionCreate = MediaAdd.extend({
  communityId: z.string().uuid().optional(),
  cityId: z.string().uuid().optional(),
  q: mobileSearchQuerySchema.optional(),
  creditName: z.string().trim().min(2).max(60).nullable(),
});
export type ContributionCreate = z.infer<typeof ContributionCreate>;
