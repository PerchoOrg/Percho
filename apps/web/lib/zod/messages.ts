/**
 * Zod schemas for messages between a buyer and an agent (phase1136): the
 * buyer's routes under `/api/mobile/messages`, the agent's under
 * `/api/mobile/agent/clients`.
 */
import { MESSAGE_MAX, QUESTION_KEYS } from '@percho/shared/messages';
import { z } from 'zod';

const uuid = z.string().uuid();
const body = z.string().trim().min(1).max(MESSAGE_MAX);

/** From a buyer: the first message to an agent starts the thread. `id` is made on the phone. */
export const buyerMessageSchema = z.object({
  id: uuid,
  agentId: uuid,
  body,
  question: z.enum(QUESTION_KEYS).optional(),
  communityId: uuid.optional(),
});
export type BuyerMessage = z.infer<typeof buyerMessageSchema>;

export const agentMessageSchema = z.object({ id: uuid, body });
export type AgentMessage = z.infer<typeof agentMessageSchema>;

const block = z.object({ action: z.literal('block') });
const unblock = z.object({ action: z.literal('unblock') });
/** A report goes to the feedback list, which knows a phone by its install id. */
const report = z.object({ action: z.literal('report'), installId: uuid });

export const threadActSchema = z.discriminatedUnion('action', [block, unblock, report]);
export type ThreadAct = z.infer<typeof threadActSchema>;

/** `join`: the lists of the client `key` names are this person's too. */
export const clientActSchema = z.discriminatedUnion('action', [
  block,
  unblock,
  report,
  z.object({ action: z.literal('join'), key: uuid }),
]);
