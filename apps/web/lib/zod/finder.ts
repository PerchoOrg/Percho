/**
 * Zod schema for `GET /api/mobile/finder` (phase780) — the Search finder's
 * conditions as the phone sends them (`finderQuery` in
 * `@percho/shared/finder`): one comma-separated parameter per group.
 *
 * Unauthenticated and buyer-facing like the pool endpoint, so every list is
 * bounded and every value but a city's name is one of a known few. `stage`
 * fails closed (§0.2): garbage reads as 0, and the pool the answer is found
 * in applies the gate.
 */
import { HOME_AMENITIES, HOME_KINDS } from '@percho/shared/community-profile';
import { FINDER_KINDS, type FinderKind, PRICE_BANDS, type PriceBand } from '@percho/shared/finder';
import { SCHOOL_GRADES } from '@percho/shared/glance';
import { z } from 'zod';

const several = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z
    .string()
    .max(1200)
    .default('')
    .transform((s) => s.split(',').filter(Boolean))
    .pipe(z.array(item).max(max));

const bands = PRICE_BANDS.map((b) => b.value) as [PriceBand, ...PriceBand[]];
const kindKeys = FINDER_KINDS.map((k) => k.key) as [FinderKind, ...FinderKind[]];
const whole = z.coerce.number().int();

export const finderQuerySchema = z.object({
  stage: whole.min(0).max(4).catch(0),
  kind: z.enum(kindKeys).default('all'),
  where: several(z.string().trim().min(1).max(60), 40),
  price: several(z.enum(bands), bands.length),
  kinds: several(z.enum(HOME_KINDS), HOME_KINDS.length),
  amenities: several(z.enum(HOME_AMENITIES), HOME_AMENITIES.length),
  built: several(z.enum(['new', 'mid', 'old']), 3),
  size: several(z.enum(['small', 'mid', 'large']), 3),
  dues: several(z.enum(['low', 'mid', 'high']), 3),
  grade: whole
    .min(0)
    .max(SCHOOL_GRADES.length - 1)
    .nullable()
    .default(null),
  minutes: whole.min(1).max(180).nullable().default(null),
});
