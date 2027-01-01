/**
 * Zod schema for `GET /api/mobile/finder` (phase780) — the Search finder's
 * conditions as the phone sends them (`finderQuery` in
 * `@percho/shared/finder`): one comma-separated parameter per group.
 *
 * Unauthenticated and buyer-facing like the pool endpoint, so every list is
 * bounded and every value but a city's name is one of a known few. `stage`
 * fails closed (§0.2): garbage reads as 0, and the pool the answer is found
 * in applies the gate.
 *
 * Since phase1095 it also reads Search's own conditions — a price range, the
 * drive to work, floors and ceilings, what most homes have — while still
 * reading the bands and minutes the agent's Picks and older bundles send.
 */
import {
  HOME_AMENITIES,
  HOME_FEATURES,
  HOME_KINDS,
  WORK_PLACES,
} from '@percho/shared/community-profile';
import {
  FINDER_KINDS,
  type FinderFilters,
  type FinderKind,
  PRICE_BANDS,
  type PriceBand,
} from '@percho/shared/finder';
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
/** A number the query may leave out: null then. */
const maybe = (n: z.ZodNumber) => n.nullable().default(null);

const stage = whole.min(0).max(4).catch(0);

/** `GET /api/mobile/finder/homes` (phase1653). */
export const finderHomesQuerySchema = z.object({ stage });

export const finderQuerySchema = z
  .object({
    stage,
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
    budgetMin: maybe(whole.min(0).max(100_000_000)),
    budgetMax: maybe(whole.min(0).max(100_000_000)),
    work: z.enum(WORK_PLACES).nullable().default(null),
    rush: maybe(whole.min(5).max(240)),
    bedsMin: maybe(whole.min(1).max(12)),
    sqftMin: maybe(whole.min(300).max(30_000)),
    lotMin: maybe(z.coerce.number().min(0).max(100)),
    builtSince: maybe(whole.min(1800).max(2100)),
    duesMax: maybe(whole.min(0).max(20_000)),
    features: several(z.enum(HOME_FEATURES), HOME_FEATURES.length),
    districts: several(z.string().trim().min(1).max(80), 20),
    newHomes: z.literal('1').optional(),
  })
  .transform(
    ({
      budgetMin,
      budgetMax,
      work,
      rush,
      newHomes,
      ...rest
    }): FinderFilters & { stage: number; kind: FinderKind } => ({
      ...rest,
      budget: budgetMin === null && budgetMax === null ? null : { min: budgetMin, max: budgetMax },
      // The phone sends a place of work only with a most; one alone narrows nothing.
      commute: work !== null && rush !== null ? { to: work, max: rush } : null,
      newHomes: newHomes === '1',
      // Asked of the homes themselves, which older apps do not do.
      bathsMin: null,
      traits: [],
    }),
  );
