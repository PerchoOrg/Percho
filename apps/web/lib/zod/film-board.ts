/**
 * What a reviewer sends about a storyboard (phase1032): `/api/review/boards/<id>`.
 */
import { MARK_REASONS } from '@/lib/review/board-view';
import { z } from 'zod';

export const boardActionBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('hold') }),
  z.object({ action: z.literal('release') }),
  z.object({ action: z.literal('pass') }),
  z.object({
    action: z.literal('send-back'),
    marks: z
      .array(
        z.object({
          position: z.number().int().min(1).max(200),
          reason: z.enum(MARK_REASONS),
          note: z.string().trim().max(300).nullish(),
        }),
      )
      .min(1)
      .max(100),
  }),
  z.object({
    action: z.literal('drop-facts'),
    // Three a side at most; a line is a row of a phone, two when reworded.
    lines: z.array(z.string().min(1).max(200)).min(1).max(6),
  }),
  z.object({ action: z.literal('cut-back'), note: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal('retry') }),
  z.object({ action: z.literal('too-few') }),
  z.object({ action: z.literal('reopen') }),
]);
export type BoardActionBody = z.infer<typeof boardActionBody>;
