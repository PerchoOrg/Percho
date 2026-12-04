/** Inputs of the city photo review actions (phase343). */
import { z } from 'zod';

export const cityPhotoVerdictSchema = z.object({
  cityId: z.string().uuid(),
  photoId: z.string().uuid(),
  status: z.enum(['approved', 'rejected', 'pending']),
});

/**
 * A community's hand verdict (phase660). Recorded beside the shared photo's,
 * so the plan can tell which community decided — owner 2026-12-04: a choice
 * made for one community must not pick places for another.
 */
export const communityPhotoVerdictSchema = z.object({
  communityId: z.string().uuid(),
  photoId: z.string().uuid(),
  status: z.enum(['approved', 'rejected', 'pending']),
});

/** A rejection that binds every place — legal reasons only. */
export const legalRejectionSchema = z.object({
  photoId: z.string().uuid(),
  reason: z.string().trim().min(3).max(200),
});
