/**
 * Body of POST /api/admin/reviews — approve one review, or hide it.
 *
 * `rejected` is "hidden". A review is written as `pending` and shown to
 * nobody until it is approved here (phase631); nothing sends one back to
 * `pending` but its writer editing it.
 */
import { z } from 'zod';

export const adminReviewVerdictSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['approved', 'rejected']),
});

export type AdminReviewVerdict = z.infer<typeof adminReviewVerdictSchema>;
