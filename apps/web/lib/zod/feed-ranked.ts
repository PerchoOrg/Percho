/**
 * Zod schema for `POST /api/mobile/feed/ranked` (phase460) — a page of the
 * whole catalogue, ranked for one buyer.
 *
 * The body is the buyer's `Profile` (`@percho/shared/recommend`) plus what
 * they have been shown. Unauthenticated and buyer-facing like the pool
 * endpoint, so every list and map is bounded: the body is the whole attack
 * surface, and an oversized profile must be refused, not scored.
 *
 * `stage` keeps its fail-closed fallback (§0.2): garbage reads as 0, the most
 * restrictive stage, and the pool endpoint this ranks applies the gate.
 */
import { HOME_AMENITIES, HOME_KINDS } from '@percho/shared/community-profile';
import { z } from 'zod';

const id = z.string().trim().min(1).max(80);
const unitId = z.string().trim().min(1).max(80);
const tally = z.object({ right: z.number().min(0).max(1e4), left: z.number().min(0).max(1e4) });

const placeMatch = z.discriminatedUnion('field', [
  z.object({ field: z.literal('priceNear'), value: z.number().positive().max(1e9).optional() }),
  z.object({ field: z.literal('corridor'), value: z.string().trim().min(1).max(20).optional() }),
  z.object({
    field: z.enum(['minutes', 'cityDrive', 'built', 'dues']),
    op: z.enum(['lte', 'gte']),
    value: z.number().min(0).max(3000),
  }),
  z.object({ field: z.enum(['tag', 'notTag']), tag: z.string().trim().min(1).max(40) }),
  z.object({
    field: z.literal('grade'),
    op: z.enum(['lte', 'gte']),
    value: z.number().int().min(0).max(10),
  }),
  z.object({
    field: z.literal('homeKind'),
    kind: z.enum(HOME_KINDS),
    only: z.literal(true).optional(),
  }),
  z.object({ field: z.literal('amenity'), amenity: z.enum(HOME_AMENITIES) }),
]);

const homeMatch = z.union([
  z.object({
    field: z.enum(['yearBuilt', 'beds']),
    op: z.enum(['gte', 'lte']),
    value: z.number().min(0).max(3000),
  }),
  z.object({
    field: z.enum(['sqft', 'price', 'sqftPerBed']),
    op: z.enum(['aboveMedian', 'belowMedian']),
  }),
]);

const sideMatch = z.object({ place: placeMatch.optional(), home: homeMatch.optional() });

export const profileSchema = z.object({
  units: z.record(unitId, tally).refine((m) => Object.keys(m).length <= 500, 'too many cities'),
  weights: z
    .record(id, z.number().min(-1).max(1))
    .refine((m) => Object.keys(m).length <= 2000, 'too many items'),
  likedUnits: z.array(unitId).max(500),
  likedPlaces: z.array(id).max(2000),
  downPlaces: z.array(id).max(2000),
  answers: z
    .array(
      z.object({
        chosen: sideMatch,
        other: sideMatch.optional(),
        value: z.number().positive().max(1e9).optional(),
      }),
    )
    .max(60),
  stated: z.object({
    schools: z.number().min(0).max(1),
    cost: z.number().min(0).max(1),
    commute: z.number().min(0).max(1),
  }),
});

export const feedRankedBodySchema = z.object({
  stage: z.number().int().min(0).max(4).catch(0),
  /** `false` is the build without homes: no home is read, none returned. */
  listings: z.boolean().default(true),
  limit: z.number().int().min(1).max(40).default(12),
  kinds: z
    .array(z.enum(['community', 'area', 'home']))
    .min(1)
    .max(3)
    .optional(),
  seen: z.array(id).max(5000).default([]),
  hidden: z.array(id).max(2000).default([]),
  profile: profileSchema,
  /**
   * `"synthetic"` ranks against made-up homes (`lib/feed/ranked/synthetic-homes.ts`)
   * instead of the real ones — for testing at FMLS scale before FMLS. Never
   * set by the app's own requests.
   */
  fixture: z.literal('synthetic').optional(),
  /** How many synthetic homes, with `fixture`. */
  syntheticCount: z.number().int().min(1).max(20000).default(10000),
});

export type FeedRankedBody = z.infer<typeof feedRankedBodySchema>;
