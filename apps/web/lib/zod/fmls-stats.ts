/**
 * The file `/admin/fmls` reads, as stored in the `fmls-stats` bucket.
 *
 * The page parses what it downloads with this before summing anything: the
 * file is written by a script on the Mac and read by a page deployed on its
 * own schedule, so one can be a version ahead of the other. What each field
 * means is in `lib/fmls-stats/cube.ts`.
 */
import { z } from 'zod';

const count = z.number().int().nonnegative();
/** One figure per trailing 12-month window, oldest first. */
const windows = z.array(count).length(5);

export const statsPlaceSchema = z.object({
  /** A city, or `''` for "the rest of this county". */
  name: z.string(),
  /** Index into `counties`. */
  county: count,
  /** Median position of its sales; absent for a "rest of county" place. */
  lat: z.number().optional(),
  lng: z.number().optional(),
});

export const statsCommunitySchema = z.object({
  rank: count,
  name: z.string(),
  city: z.string(),
  county: z.string(),
  /** Amenity community, community selling new homes now, or neither. */
  kind: z.enum(['amenity', 'new', 'plain']),
  sales: windows,
  /** Sales a year, averaged over the last three windows. */
  perYear: z.number(),
  medianPrice: z.number().nullable(),
  /** Yearly volume × the assumed commission rate. */
  pool: z.number(),
  newShare: z.number(),
  active: count,
  /** Share of resale listings held by the busiest listing agent. */
  topAgentShare: z.number().nullable(),
  inPercho: z.boolean(),
  filmed: z.boolean(),
});

export const statsOfficeSchema = z.object({
  name: z.string(),
  county: z.string(),
  /** Listing-side closings per window. */
  sales: windows,
  /** Volume of the latest window. */
  volume: z.number(),
  newShare: z.number(),
});

export const fmlsStatsSchema = z
  .object({
    version: z.literal(1),
    builtAt: z.string(),
    /** `YYYY-MM`, oldest first. */
    months: z.array(z.string()).length(60),
    counties: z.array(z.string()).min(1),
    places: z.array(statsPlaceSchema).min(1),
    closedCount: count,
    activeCount: count,
    /** Closed cells, sorted by key: key deltas, sales, volume $K, list price $K, days on market. */
    keys: z.array(count),
    sales: z.array(count),
    volumeK: z.array(z.number()),
    listK: z.array(z.number()),
    days: z.array(z.number()),
    /** Active cells: packed key (no month) and count. */
    activeKeys: z.array(count),
    activeCounts: z.array(count),
    communities: z.array(statsCommunitySchema),
    offices: z.array(statsOfficeSchema),
  })
  .refine(
    (s) =>
      [s.sales, s.volumeK, s.listK, s.days].every((col) => col.length === s.keys.length) &&
      s.activeCounts.length === s.activeKeys.length,
    'cell columns differ in length',
  );

export type StatsPlace = z.infer<typeof statsPlaceSchema>;
export type StatsCommunity = z.infer<typeof statsCommunitySchema>;
export type StatsOffice = z.infer<typeof statsOfficeSchema>;
export type FmlsStats = z.infer<typeof fmlsStatsSchema>;
