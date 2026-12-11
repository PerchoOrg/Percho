/**
 * Where `percho.co/go` may send a reader on (phase954): only a page of this
 * site that an email links to — a Community Picks list (with the community's
 * card as `#<slug>`), a home, a community, a city. Anything else is refused,
 * so the page is no open redirect.
 */
import { z } from 'zod';

export const goTargetSchema = z
  .string()
  .regex(/^\/(p|v|c|city)\/[A-Za-z0-9/_-]+(#[a-z0-9-]+)?$/)
  .refine((s) => !s.includes('//'), 'one path, not a host');
