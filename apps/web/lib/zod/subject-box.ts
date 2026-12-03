/**
 * Request bodies of `POST /api/mobile/agent/subject-box` (phase600): the part
 * of a photo its clip must keep on screen, as somebody drew it — and, as a
 * request of its own (phase601), the re-cut that puts it in the film.
 */
import { z } from 'zod';

const unit = z.number().min(0).max(1);
const reason = z.string().trim().max(500);

export const SubjectBoxSave = z.object({
  photoId: z.string().uuid(),
  /** [x, y, w, h], normalized, top-left origin — or null: no single subject. */
  box: z.tuple([unit, unit, unit, unit]).nullable(),
  /** Why, in the person's words — kept with the ruling (phase606). */
  reason: reason.optional(),
});
export type SubjectBoxSave = z.infer<typeof SubjectBoxSave>;

export const SubjectBoxRecut = z.object({
  photoId: z.string().uuid(),
  recut: z.literal(true),
});
export type SubjectBoxRecut = z.infer<typeof SubjectBoxRecut>;

/** "The proposed box is right" (phase606). */
export const SubjectBoxApprove = z.object({
  photoId: z.string().uuid(),
  approve: z.literal(true),
  reason: reason.optional(),
});
export type SubjectBoxApprove = z.infer<typeof SubjectBoxApprove>;

/** "Take this photo out" (phase611). */
export const PhotoDelete = z.object({
  photoId: z.string().uuid(),
  delete: z.literal(true),
  reason: reason.optional(),
});
export type PhotoDelete = z.infer<typeof PhotoDelete>;

/** The film-wide re-cut (phase611): a community's film, or a city's (phase612). */
export const FilmRecut = z.object({
  slug: z.string().trim().min(1).max(200),
  kind: z.enum(['community', 'city']).default('community'),
});
export type FilmRecut = z.infer<typeof FilmRecut>;
