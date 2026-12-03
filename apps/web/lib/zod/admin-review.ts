/**
 * Body of POST /api/admin/reviews — show or hide one review.
 *
 * `rejected` is "hidden". There is no `pending` to send a review back to: a
 * review is live when it is written (phase603).
 */
import { z } from 'zod';

export const adminReviewVerdictSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['approved', 'rejected']),
});

export type AdminReviewVerdict = z.infer<typeof adminReviewVerdictSchema>;
