/**
 * The `?s=` on `percho.co/app` (phase586): which handed-out link a visitor
 * came through — one per agent or channel, e.g. `kw-stanley`. Folded to lower
 * case; the same bound is a check on `link_clicks.source`.
 */
import { z } from 'zod';

export const linkSourceSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
