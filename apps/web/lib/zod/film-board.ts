/**
 * What a reviewer sends about a storyboard (phase1032): `/api/review/boards/<id>`.
 */
import { OWN_LINES_PRINTED, OWN_LINE_PRINTED_MAX } from '@/lib/communities/own-lines';
import { MARK_REASONS } from '@/lib/review/board-view';
import { z } from 'zod';

/**
 * A board's photographs as the reviewer put them (`lib/review/order.ts`):
 * its lines in order, each with the photographs under it. The marks' positions
 * are in this order.
 */
const order = z
  .array(
    z.object({
      line: z.number().int().min(0).max(199),
      photos: z.array(z.string().uuid()).min(1).max(200),
    }),
  )
  .min(1)
  .max(200)
  .optional();

/** The shots marked, by their place on the board, each with its reason. */
const marks = z
  .array(
    z.object({
      position: z.number().int().min(1).max(200),
      reason: z.enum(MARK_REASONS),
      note: z.string().trim().max(300).nullish(),
    }),
  )
  .min(1)
  .max(100);

export const boardActionBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('hold') }),
  z.object({ action: z.literal('release') }),
  z.object({ action: z.literal('pass'), order }),
  z.object({
    action: z.literal('send-back'),
    order,
    marks,
  }),
  z.object({
    action: z.literal('drop-facts'),
    lines: z
      .array(z.string().min(1).max(OWN_LINE_PRINTED_MAX))
      .min(1)
      .max(2 * OWN_LINES_PRINTED),
  }),
  z.object({ action: z.literal('cut-back'), note: z.string().trim().min(1).max(1000) }),
  // The photographs of a film on show changed (phase1404): put in another order,
  // marked, or both; `retell` asks for new lines over the new order.
  z.object({
    action: z.literal('change-shown'),
    order,
    marks: marks.optional(),
    retell: z.boolean().optional(),
  }),
  z.object({ action: z.literal('retry') }),
  z.object({ action: z.literal('too-few') }),
  z.object({ action: z.literal('reopen') }),
  z.object({ action: z.literal('retell'), order }),
]);
export type BoardActionBody = z.infer<typeof boardActionBody>;

/** A photograph taken off a basic card or put back (phase1546), or made its cover (phase1567). */
export const basicPhotoBody = z.union([
  z.object({ out: z.boolean() }),
  z.object({ cover: z.literal(true) }),
]);
export type BasicPhotoBody = z.infer<typeof basicPhotoBody>;
