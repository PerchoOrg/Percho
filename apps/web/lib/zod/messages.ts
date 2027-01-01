/**
 * Zod schemas for messages between a buyer and an agent (phase1137): the
 * buyer's routes under `/api/mobile/messages`, the agent's under
 * `/api/mobile/agent/clients`.
 */
import { MEDIA_MIMES } from '@/lib/messages/media';
import { MEDIA_MAX, MESSAGE_MAX, QUESTION_KEYS, VIDEO_MAX_S } from '@percho/shared/messages';
import { z } from 'zod';

const uuid = z.string().uuid();
const body = z.string().trim().max(MESSAGE_MAX);
const side = z.number().int().positive().max(20000).nullable();
/** One photo or video, already uploaded to the path the server gave for it (phase1174). */
const media = z.object({
  path: z.string().max(120),
  kind: z.enum(['photo', 'video']),
  w: side,
  h: side,
  /** A video's length; a little over the limit is the picker's rounding. */
  s: z
    .number()
    .positive()
    .max(VIDEO_MAX_S + 1)
    .nullable(),
});
/** What a message may carry beside its words (phase1172): a community, a home, photos and videos. */
const carried = {
  communityId: uuid.optional(),
  listingId: uuid.optional(),
  media: z.array(media).min(1).max(MEDIA_MAX).optional(),
};
/** Words, or something carried: a message of nothing is not one. */
const says = (m: {
  body: string;
  communityId?: string | undefined;
  listingId?: string | undefined;
  media?: unknown[] | undefined;
}) =>
  m.body.length > 0 ||
  m.communityId !== undefined ||
  m.listingId !== undefined ||
  m.media !== undefined;
const empty = { message: 'empty', path: ['body'] };

/** From a buyer: the first message to an agent starts the thread. `id` is made on the phone. */
export const buyerMessageSchema = z
  .object({
    id: uuid,
    agentId: uuid,
    body,
    question: z.enum(QUESTION_KEYS).optional(),
    ...carried,
  })
  .refine(says, empty);
export type BuyerMessage = z.infer<typeof buyerMessageSchema>;

export const agentMessageSchema = z
  .object({
    id: uuid,
    body,
    ...carried,
    /**
     * The agent has told the client themselves, by a link: no notice of ours
     * (phase1179), and the message is kept as sent that way (phase1182).
     */
    quiet: z.boolean().optional(),
  })
  .refine(says, empty);
export type AgentMessage = z.infer<typeof agentMessageSchema>;

/** Asking where to put a message's photos and videos, by what each is. */
export const mediaSlotsSchema = z.object({
  items: z
    .array(z.object({ mime: z.enum(MEDIA_MIMES) }))
    .min(1)
    .max(MEDIA_MAX),
});

const block = z.object({ action: z.literal('block') });
const unblock = z.object({ action: z.literal('unblock') });
/** A report goes to the feedback list, which knows a phone by its install id. */
const report = z.object({ action: z.literal('report'), installId: uuid });

export const threadActSchema = z.discriminatedUnion('action', [block, unblock, report]);
export type ThreadAct = z.infer<typeof threadActSchema>;

/**
 * `join`: the lists of the client `key` names are this person's too. `part`:
 * this account is not the client whose link it opened (phase1636).
 */
export const clientActSchema = z.discriminatedUnion('action', [
  block,
  unblock,
  report,
  z.object({ action: z.literal('join'), key: uuid }),
  z.object({ action: z.literal('part') }),
]);

/** An agent as `percho.co/messages/with/<slug>` names them (phase1636). */
export const agentSlugSchema = z.string().regex(/^[a-z0-9-]{1,120}$/);
