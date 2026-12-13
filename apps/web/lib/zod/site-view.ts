/**
 * One page shown on percho.co (phase1038), as `PageViewBeacon` sends it to
 * `POST /api/site/view`. The bounds are `site_views`' checks; a referrer or
 * source that does not fit is dropped, not refused — the view still counts.
 */
import { z } from 'zod';
import { linkSourceSchema } from './link-source';

export const siteViewSchema = z.object({
  path: z
    .string()
    .regex(/^\/[^?#]*$/)
    .max(200),
  visit: z
    .string()
    .regex(/^[a-z0-9]{8,32}$/)
    .optional()
    .catch(undefined),
  referrer: z.string().max(100).optional().catch(undefined),
  source: linkSourceSchema.optional().catch(undefined),
});

/** Pages that are not the public site: the console, the review queue, the API. */
export const NOT_COUNTED = /^\/(admin|review|api|auth)(\/|$)/;
