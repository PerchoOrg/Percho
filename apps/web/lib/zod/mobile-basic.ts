/**
 * GET /api/mobile/basic (phase1554): one place's basic card, by its kind and
 * its page's slug, or the cards of a city's communities (`in`).
 */
import { z } from 'zod';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(120);

export const mobileBasicSchema = z.union([
  z.object({ in: slug }),
  z.object({ kind: z.enum(['community', 'city', 'area']), slug }),
]);
