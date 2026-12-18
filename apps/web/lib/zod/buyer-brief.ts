/**
 * A buyer's brief, as `scripts/admin/buyer-brief.ts` reads it from a file
 * (phase1063): what one of an agent's clients is looking for, in the terms the
 * FMLS feed can answer. The file holds conditions only — never who the buyer
 * is; `label` is what the printout is headed.
 */
import { z } from 'zod';

const names = z.array(z.string().trim().min(3).max(60)).max(8).default([]);

export const buyerBriefSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    price: z.object({
      min: z.number().int().nonnegative().default(0),
      max: z.number().int().positive(),
    }),
    bedsMin: z.number().int().min(1).max(10).default(1),
    /** The home's high school is one of these ("North Gwinnett"); any when empty. */
    high: names,
    middle: names,
    cities: names,
    notCities: names,
    /** A preference, not a condition: homes built since are counted beside the rest. */
    builtSince: z.number().int().min(1900).max(2100).optional(),
  })
  .strict();
export type BuyerBrief = z.infer<typeof buyerBriefSchema>;
