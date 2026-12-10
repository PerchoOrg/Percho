/**
 * Zod schemas for Community Picks (phase888): the agent's routes under
 * `/api/mobile/agent/picks` and the client's under `/api/picks/<code>`.
 *
 * The conditions are the Search finder's (`FinderFilters`), sent as an object
 * here rather than the finder endpoint's query string; every value but a
 * city's name is one of a known few.
 */
import { HOME_AMENITIES, HOME_KINDS } from '@percho/shared/community-profile';
import { FINDER_KINDS, type FinderKind, PRICE_BANDS, type PriceBand } from '@percho/shared/finder';
import { SCHOOL_GRADES } from '@percho/shared/glance';
import { z } from 'zod';

const bands = PRICE_BANDS.map((b) => b.value) as [PriceBand, ...PriceBand[]];
const kindKeys = FINDER_KINDS.map((k) => k.key) as [FinderKind, ...FinderKind[]];

export const pickFiltersSchema = z.object({
  where: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  price: z.array(z.enum(bands)).max(bands.length).default([]),
  kinds: z.array(z.enum(HOME_KINDS)).max(HOME_KINDS.length).default([]),
  grade: z
    .number()
    .int()
    .min(0)
    .max(SCHOOL_GRADES.length - 1)
    .nullable()
    .default(null),
  minutes: z.number().int().min(1).max(180).nullable().default(null),
  amenities: z.array(z.enum(HOME_AMENITIES)).max(HOME_AMENITIES.length).default([]),
  built: z
    .array(z.enum(['new', 'mid', 'old']))
    .max(3)
    .default([]),
  size: z
    .array(z.enum(['small', 'mid', 'large']))
    .max(3)
    .default([]),
  dues: z
    .array(z.enum(['low', 'mid', 'high']))
    .max(3)
    .default([]),
});

export type PickFilters = z.infer<typeof pickFiltersSchema>;

export const pickPreviewSchema = z.object({
  filters: pickFiltersSchema,
  kind: z.enum(kindKeys).default('all'),
});

const note = z.string().trim().max(1000);

export const pickCreateSchema = z.object({
  clientName: z.string().trim().min(1).max(80),
  title: z.string().trim().max(120).optional(),
  note: note.optional(),
  filters: pickFiltersSchema,
  kind: z.enum(kindKeys).default('all'),
  communityIds: z.array(z.string().uuid()).min(1).max(30),
  watchNew: z.boolean().default(true),
});

export const pickPatchSchema = z
  .object({
    clientName: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(120),
    note: note.nullable(),
    communityIds: z.array(z.string().uuid()).min(1).max(30),
    watchNew: z.boolean(),
    closed: z.boolean(),
  })
  .partial();

/** The agent sends some new homes and passes over the rest. */
export const pickSendSchema = z.object({
  sent: z.array(z.string().uuid()).max(200),
  skipped: z.array(z.string().uuid()).max(200),
});

// ─── The client's page ────────────────────────────────────────────────────────

export const pickCodeSchema = z.string().regex(/^[a-z0-9]{6,16}$/);

export const pickReactSchema = z.object({
  communityId: z.string().uuid(),
  /** null takes a heart or a pass back. */
  verdict: z.enum(['like', 'pass']).nullable().optional(),
  note: note.nullable().optional(),
});

/** What the page saw: the list opened, a tour played, a home opened. */
export const pickSeenSchema = z.object({
  communityId: z.string().uuid().optional(),
  watched: z.boolean().optional(),
  homeId: z.string().uuid().optional(),
});

export const pickFollowSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  /** A field people do not see; a bot fills it. */
  website: z.string().max(200).optional(),
});
