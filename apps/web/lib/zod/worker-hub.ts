/**
 * Request schemas for the /admin worker hub endpoints.
 *
 * The log and service routes take an agent id that ends up selecting a file to
 * read and a launchd label to kick, so neither a path nor a label may be
 * shaped by the request (CLAUDE.md §4).
 */

import { SERVICE_ACTIONS } from '@/lib/worker-hub/services';
import { z } from 'zod';

/**
 * The shape of an agent id. Whether there is such an agent is the route's to
 * say (`findManaged` reads the Mac's LaunchAgents; off the Mac, the last
 * report does) — the pattern is what keeps anything else out of a command.
 */
const AgentId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'unknown agent');

export const WorkerLogQuery = z.object({
  source: AgentId,
  /** Substring filter, applied server-side so the browser never holds 12 MB. */
  q: z.string().max(200).optional(),
  /** '0' shows ffmpeg progress spam; anything else hides it. */
  noise: z.enum(['0', '1']).default('1'),
  limit: z.coerce.number().int().min(50).max(1000).default(300),
});

export type WorkerLogQuery = z.infer<typeof WorkerLogQuery>;

export const WorkerServiceBody = z.object({
  action: z.enum(SERVICE_ACTIONS),
  /** One service, or the render workers together. */
  ids: z.array(AgentId).min(1).max(20),
});

export type WorkerServiceBody = z.infer<typeof WorkerServiceBody>;
