/**
 * POST /api/site/agent-signup — the address an agent leaves on the Agents page.
 * The bounds are `agent_signups`' checks. `website` is a field people never
 * see; a form that arrives with it filled was filled by a bot.
 */
import { z } from 'zod';
import { linkSourceSchema } from './link-source';

export const agentSignupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  wants: z.enum(['updates', 'android']),
  place: z.string().trim().max(160).default(''),
  /** A source that is not a plain slug is dropped: the address still counts. */
  source: linkSourceSchema.optional().catch(undefined),
  website: z.string().max(500).default(''),
});

export type AgentSignup = z.infer<typeof agentSignupSchema>;
