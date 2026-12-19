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
    /** The buyer said new or nearly new, not "prefer": only homes built since (or new by the listing's word) fit. */
    builtRequired: z.boolean().default(false),
    /** The language the page opens in; the buyer can switch it. */
    lang: z.enum(['en', 'zh']).default('en'),
    /** Preferences, counted beside the fit: one level, no association. */
    oneLevel: z.boolean().default(false),
    noHoa: z.boolean().default(false),
    /**
     * A place the buyer wants to stay within a drive of ("30 minutes from
     * Duluth"). The feed is read around it and each community's drive measured.
     */
    anchor: z
      .object({
        name: z.string().trim().min(1).max(40),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        minutes: z.number().int().min(5).max(120),
      })
      .optional(),
  })
  .strict();
export type BuyerBrief = z.infer<typeof buyerBriefSchema>;

/** What the feed said of one community of a page when the page was made. */
const placeFactsSchema = z.object({
  /** Homes that fit the brief sold there in the twelve months before; of them, the new. */
  sold: z.number().int().nonnegative(),
  soldNew: z.number().int().nonnegative(),
  /** Year built across the fitting homes, for sale and sold. */
  built: z.object({ from: z.number().int(), to: z.number().int() }).nullable(),
  /** The drive to the brief's anchor, off-peak and at rush, in minutes. */
  drive: z.object({ min: z.number().int(), max: z.number().int() }).optional(),
  /** Of the fitting homes, for sale and sold: those on one level, those with no association. */
  oneLevel: z.number().int().nonnegative().optional(),
  noHoa: z.number().int().nonnegative().optional(),
});
export type BriefPlaceFacts = z.infer<typeof placeFactsSchema>;

/** A line in both of the page's languages; the Chinese is shown where there is one. */
const wordsSchema = z.object({
  en: z.string().trim().min(1).max(240),
  zh: z.string().trim().min(1).max(240).optional(),
});

/**
 * A block of facts above a page's communities, answering what one buyer asked
 * that no community card answers — how many communities a city has and where
 * one stands among them, what the budget buys here against another metro. A
 * small table: a title, optional column heads, rows of a label and its values,
 * and where the figures are from. Written per buyer and read by the owner
 * before the page goes out.
 */
export const briefBlockSchema = z.object({
  title: wordsSchema,
  columns: z.array(wordsSchema).max(6).default([]),
  rows: z
    .array(z.object({ label: wordsSchema, values: z.array(wordsSchema).min(1).max(6) }))
    .min(1)
    .max(24),
  /** Where the figures are from, and what they leave out — longer than a cell. */
  source: z
    .object({
      en: z.string().trim().min(1).max(600),
      zh: z.string().trim().min(1).max(600).optional(),
    })
    .optional(),
});
export type BriefBlock = z.infer<typeof briefBlockSchema>;

/**
 * The brief as a list holds it (`community_picks.brief`): the conditions a
 * home answers, and each community's facts by its id. Where the buyer will
 * live is the list's communities, so the brief's cities are not kept.
 */
export const pickBriefSchema = buyerBriefSchema
  .omit({ label: true, cities: true, notCities: true })
  .extend({
    facts: z.record(z.string().uuid(), placeFactsSchema).default({}),
    blocks: z.array(briefBlockSchema).max(6).default([]),
    /** The day the feed was read, YYYY-MM-DD. */
    readOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  });
export type PickBrief = z.infer<typeof pickBriefSchema>;

/** A stored brief read back; null for a list without one, or one that no longer fits the shape. */
export function pickBriefOf(value: unknown): PickBrief | null {
  if (value === null || value === undefined) return null;
  const parsed = pickBriefSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
