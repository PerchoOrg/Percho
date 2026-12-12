/**
 * Zod schema for GET /api/mobile/lookup (phase977) — a home's address, or a
 * portal link that carries one.
 *
 *   q       the words or link as typed or pasted (at most `LOOKUP_MAX`)
 *   from    'agent' (the Agent tab's Look up a home) or 'search'
 *   keep    '1' when the lookup was opened and is logged; the Search row's
 *           preview while typing sends '0'
 */
import { LOOKUP_MAX } from '@percho/shared/lookup';
import { z } from 'zod';

export const mobileLookupQuerySchema = z.object({
  q: z.string().trim().min(5).max(LOOKUP_MAX),
  from: z.enum(['agent', 'search']).catch('search'),
  keep: z
    .enum(['0', '1'])
    .catch('0')
    .transform((v) => v === '1'),
});

export type MobileLookupQuery = z.infer<typeof mobileLookupQuerySchema>;
