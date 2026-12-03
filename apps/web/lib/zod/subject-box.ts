/**
 * Request bodies of `POST /api/mobile/agent/subject-box` (phase600): the part
 * of a photo its clip must keep on screen, as somebody drew it — and, as a
 * request of its own (phase601), the re-cut that puts it in the film.
 */
import { z } from 'zod';

const unit = z.number().min(0).max(1);

export const SubjectBoxSave = z.object({
  photoId: z.string().uuid(),
  /** [x, y, w, h], normalized, top-left origin — or null: no single subject. */
  box: z.tuple([unit, unit, unit, unit]).nullable(),
});
export type SubjectBoxSave = z.infer<typeof SubjectBoxSave>;

export const SubjectBoxRecut = z.object({
  photoId: z.string().uuid(),
  recut: z.literal(true),
});
export type SubjectBoxRecut = z.infer<typeof SubjectBoxRecut>;
