/**
 * `communities.profile` — what a community's explore page says (phase339).
 *
 * One researched document per community, the way `cities.profile` is one per
 * city. The page it feeds is a single screen of tiles, so the limits here are
 * the tiles' limits: a verdict line that fits half a phone's width, a figure
 * that fits a tile. A string that would wrap is refused when the profile is
 * written, not discovered on a phone.
 *
 * Wire shape: `packages/shared/src/community-profile.ts`.
 *
 * NO INCOME, SAFETY OR CRIME FIELD, on purpose — see that file.
 */

import {
  type CommunityProfile,
  FACT_TIERS,
  HOME_AMENITIES,
  HOME_FEATURES,
  NEAREST_KINDS,
  WORK_PLACES,
} from '@percho/shared/community-profile';
import { z } from 'zod';
import { OWN_LINES_PRINTED, OWN_LINE_PRINTED_MAX, OWN_WHY_MAX } from '../communities/own-lines';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const link = z.string().url().startsWith('https://');
/** A figure as it is printed: "$747K", "#3 · #6". */
const display = z.string().min(1).max(16);
/** One verdict line — half the page wide, two lines at most. */
const verdictLine = z.string().min(3).max(30);

/** One researched line: what it says, why it matters, the page that says it or "material". */
const fact = z.object({
  line: z.string().min(1).max(OWN_LINE_PRINTED_MAX),
  why: z
    .string()
    .min(1)
    .max(OWN_WHY_MAX * 1.25),
  source: z.string().min(1).max(500),
  /** The head it is drawn under and its place there (phase1564). */
  tier: z.enum(FACT_TIERS).optional(),
  rank: z.number().int().min(0).optional(),
});

/** A community's researched facts: every line kept of a side, eight at most, and one at least. */
export const communityFactsSchema = z
  .object({
    good: z.array(fact).max(OWN_LINES_PRINTED),
    watch: z.array(fact).max(OWN_LINES_PRINTED),
  })
  .refine((f) => f.good.length + f.watch.length > 0, { message: 'no fact in either list' });

const rank = z.object({
  group: z.string().min(1).max(16),
  label: z.string().min(1).max(16),
  note: z.string().max(20).optional(),
  rank: display,
  of: z.string().min(1).max(20),
  percentile: z.number().min(0).max(100),
  percentile2: z.number().min(0).max(100).optional(),
  tile: z.string().min(2).max(6).optional(),
  distance: z.string().min(3).max(8).optional(),
});

const homeSpan = z.object({ lo: z.number(), mid: z.number(), hi: z.number() });

export const communityProfileSchema = z.object({
  asOf: day,
  verdict: z.object({
    // Both may be empty: a computed profile leads with a finding only when one
    // is strong enough (`lib/communities/profile-build.ts`), and the page then
    // opens on its tiles.
    good: z.array(verdictLine).max(3),
    watch: z.array(verdictLine).max(3),
  }),
  ranks: z
    .object({
      rows: z.array(rank).min(1).max(10),
      schools: z
        .array(z.object({ name: z.string().min(1).max(28), url: link }))
        // Three levels, and three schools at one where a place is that divided.
        .max(9)
        .optional(),
      note: z.string().max(80).optional(),
    })
    .optional(),
  homeValue: z
    .object({
      area: z.string().min(1).max(20),
      display,
      change: z.string().min(1).max(20),
      headline: z.string().min(1).max(48),
      baseline: z.string().min(1).max(20),
      series: z
        .array(
          z.object({
            year: z.number().int().min(1990).max(2100),
            value: z.number().positive(),
            baseline: z.number().positive(),
          }),
        )
        .min(3)
        .max(20),
      holding: z
        .object({
          display,
          basis: z.string().min(1).max(80),
          rows: z
            .array(
              z.object({
                label: z.string().min(1).max(20),
                usd: z.number().positive(),
                note: z.string().max(14).optional(),
              }),
            )
            .min(1)
            .max(6),
        })
        .optional(),
    })
    .optional(),
  estimate: z
    .object({
      display,
      label: z.string().min(1).max(20),
      basis: z.string().min(1).max(80),
    })
    .optional(),
  commute: z
    .object({
      asOf: day,
      to: z.record(
        z.enum(WORK_PLACES),
        z
          .object({
            offPeak: z.number().int().min(1).max(300),
            rush: z.number().int().min(1).max(300),
          })
          .refine((d) => d.rush >= d.offPeak, { message: 'rush is quicker than off-peak' }),
      ),
    })
    .optional(),
  highway: z
    .object({
      display,
      label: z.string().min(1).max(20),
      basis: z.string().min(1).max(80),
    })
    .optional(),
  feature: z
    .object({
      display,
      label: z.string().min(1).max(20),
      basis: z.string().min(1).max(80),
    })
    .optional(),
  /**
   * An age-restricted community (phase1245 — owner 2026-12-24: 「要不要把55社区
   * 标记出来」, 「标」): the youngest a resident the rule asks for may be, the
   * sentence of the community's own page that says so, and that page. A fact
   * of the place with its source, never a word on who a place suits. Absent
   * for every other community, and for one no page was found to say it of.
   */
  age: z
    .object({
      min: z.number().int().min(50).max(75),
      rule: z.string().min(1).max(200),
      source: z.string().url(),
    })
    .optional(),
  priceRange: homeSpan
    .extend({
      basis: z.enum(['sold', 'asking']),
      count: z.number().int().min(1),
    })
    .optional(),
  salesOf: z.string().min(1).max(120).optional(),
  schoolDistrict: z.string().min(1).max(80).optional(),
  cityPrice: z
    .object({
      city: z.string().min(1).max(80),
      mid: z.number().positive(),
      sales: z.number().int().min(1),
    })
    .optional(),
  homeFacts: z
    .object({
      sales: z.number().int().min(1),
      since: z.string().regex(/^\d{4}-\d{2}$/),
      kinds: z.array(z.enum(['house', 'townhome', 'condo'])).max(3),
      built: homeSpan.optional(),
      sqft: homeSpan.optional(),
      lotAcres: homeSpan.optional(),
      duesMonthly: z.number().positive().optional(),
      amenities: z.array(z.enum(HOME_AMENITIES)).max(HOME_AMENITIES.length),
      beds: homeSpan.optional(),
      features: z.array(z.enum(HOME_FEATURES)).max(HOME_FEATURES.length).optional(),
    })
    .optional(),
  dues: z
    .object({
      display,
      period: z.string().min(1).max(12),
      headline: z.string().min(1).max(48),
      tile: z.object({
        included: z.string().min(1).max(22),
        separate: z.string().min(1).max(22),
      }),
      included: z
        .array(z.object({ title: z.string().min(1).max(24), note: z.string().max(40).optional() }))
        .min(1)
        .max(5),
      separate: z
        .array(
          z.object({
            title: z.string().min(1).max(24),
            note: z.string().max(48).optional(),
            url: link.optional(),
          }),
        )
        .max(5),
    })
    .optional(),
  words: z
    .object({
      lead: z.string().min(1).max(16),
      leadNote: z.string().min(1).max(30),
      scope: z.string().min(1).max(40),
      rows: z
        .array(z.object({ word: z.string().min(1).max(18), pct: z.number().min(0).max(100) }))
        .min(1)
        .max(6),
    })
    .optional(),
  events: z
    .array(
      z
        .object({
          date: day,
          until: day.optional(),
          title: z.string().min(1).max(28),
          where: z.string().min(1).max(40),
          url: link.optional(),
        })
        .refine((e) => !e.until || e.until >= e.date, { message: 'until is before date' }),
    )
    .max(8)
    .optional(),
  // Researched lines about the place itself; `cleanOwnLines` is the rule they pass first.
  facts: communityFactsSchema.optional(),
  nearest: z
    .array(
      z.object({
        kind: z.enum(NEAREST_KINDS),
        name: z.string().min(1).max(80),
        miles: z.number().min(0).max(30),
      }),
    )
    .min(1)
    .max(NEAREST_KINDS.length)
    .optional(),
  // Facts about the place only — no crime figure fits this shape on purpose.
  safety: z
    .object({
      rows: z
        .array(
          z.object({
            label: z.string().min(1).max(16),
            name: z.string().min(1).max(48),
            note: z.string().max(12).optional(),
          }),
        )
        .min(1)
        .max(4),
    })
    .optional(),
  // Up to 40 since phase527 (24 from phase370), under headings: own site,
  // Nextdoor, Reddit, Maps, YouTube, Facebook groups, news; Zillow, Redfin,
  // Trulia, Homes.com, Realtor.com, property records; three schools, the
  // district and its zone lookup; the crime map and the flood map; the city,
  // the county and Walk Score; Street View, the drives and what is nearby —
  // and a researched page or two.
  links: z
    .array(
      z.object({
        label: z.string().min(1).max(18),
        url: link,
        group: z.string().min(1).max(12).optional(),
      }),
    )
    .max(40)
    .optional(),
  sources: z.array(z.object({ name: z.string().min(1).max(80), url: link.optional() })).min(1),
});
export type StoredCommunityProfile = z.infer<typeof communityProfileSchema>;

// What the schema accepts must fit what the apps read; this line fails to
// compile when the two drift.
const _fitsTheWire = (p: StoredCommunityProfile): CommunityProfile => p;
void _fitsTheWire;

/**
 * A researched document under `scripts/admin/community-profiles/`: any of the
 * blocks, each replacing the computed one (`mergeProfile`).
 */
export const communityProfileResearchSchema = communityProfileSchema.partial();

/**
 * What a feed card reads of a profile (phase1590): its figures and what Search
 * and the questions go by. The phone's feed reads every filmed community's,
 * and the whole document is five times this — the page's links, facts, taxes.
 */
export const cardProfileSchema = communityProfileSchema.pick({
  priceRange: true,
  cityPrice: true,
  estimate: true,
  homeValue: true,
  homeFacts: true,
  feature: true,
  age: true,
  ranks: true,
  commute: true,
  schoolDistrict: true,
  highway: true,
});
export type CardProfile = z.infer<typeof cardProfileSchema>;

/** A stored profile, or null when the column is empty or no longer fits. */
export function parseCommunityProfile(raw: unknown): StoredCommunityProfile | null {
  const parsed = communityProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
