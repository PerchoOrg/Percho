/**
 * Request and queue-row shapes for the film steps the Mac runs (phase614).
 * Apart from `lib/worker-hub/mac-steps.ts` so the page, which imports that
 * file, does not carry zod to the browser.
 */

import { MAC_STEPS } from '@/lib/worker-hub/mac-steps';
import { z } from 'zod';

/**
 * What the Mac is told. Checked on the Mac too, before any of it reaches a
 * command line: a slug is letters, digits and hyphens, a run is a uuid.
 */
export const macStepArgs = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}$/),
  runId: z.string().uuid(),
  /** The community's id — or the city's, when `city` is set (phase843). */
  communityId: z.string().uuid(),
  /** A city film's step: the Mac adds `--city`. */
  city: z.boolean().optional(),
});
export type MacStepArgs = z.infer<typeof macStepArgs>;

export const macStepBody = z.object({
  step: z.enum(MAC_STEPS),
  runId: z.string().uuid(),
});
