/**
 * What a filmed community's Explore page must carry before its film goes out,
 * and what a community may be called (phase527).
 *
 * Owner 2026-12-02, after a batch of thirty films shipped with one Resources
 * link, no Safety and — for three — a county plat's name on the card:
 * 「explore page 怎么能保证基础的数据是完整和准确的 这个非常重要」. The pipeline's
 * `explore` step and `pnpm community:audit` both read this file, so "complete"
 * means one thing.
 *
 * Pure: the callers read the rows.
 */
import { parseCommunityProfile } from '@/lib/zod/community-profile';

/**
 * A county plat or a section of a community, not the community.
 *
 * County GIS rows are named after the recorded plat ("Vickery Land Company
 * Phase 4a 5a", "Chattahoochee River Club Phase 3a2") and Nextdoor splits one
 * community by side ("Heritage at Roswell North Townhomes"). A buyer knows the
 * place by its own name, and the page's search links (Zillow, Reddit, YouTube)
 * find nothing under the plat's.
 */
const PLAT_WORDS =
  /\b(phase|ph|unit|section|sec|pod|tract|parcel|block|blk|lot|llc|inc|l\.?p\.?|land company|development company|holdings)\b/i;
/** "3a2", "4b", "5A1" — a plat's sheet code. */
const SHEET_CODE = /\b\d+[a-z]\d*\b/i;
const SIDE_OF = /\b(north|south|east|west)\s+(townhomes?|condos?|homes|villas)$/i;

export function communityNameIssue(name: string): string | null {
  const n = name.trim();
  if (PLAT_WORDS.test(n) || SHEET_CODE.test(n))
    return `"${n}" reads as a county plat, not a community's name`;
  if (SIDE_OF.test(n)) return `"${n}" names one side of a community`;
  return null;
}

/** Headings every computed page has; a page missing one was built from a stale table. */
const LINK_GROUPS = ['Community', 'Homes', 'Schools', 'Safety'] as const;
const MIN_LINKS = 12;

export interface ExploreSubject {
  name: string;
  city: string | null;
  cover_storage_path: string | null;
  profile: unknown;
}

export interface ExploreIssues {
  /** The page is incomplete or wrong; the film must not go out. */
  blocking: string[];
  /** Worth a look; not a reason to hold the film. */
  warnings: string[];
}

export function exploreIssues(
  c: ExploreSubject,
  {
    cover = true,
    factsAsked,
  }: {
    /** The cover is cut from the film, so the step that runs before it cannot ask. */
    cover?: boolean;
    /**
     * Whether the community was ever asked for its facts alone (`factsAsked`,
     * `facts-ask.ts`; phase1307). A page that prints none is held back when it
     * was not — the `facts` step has not run, or its ask failed — and let
     * through when it was: asked, and nothing found or nothing fit to print.
     * A caller that has not read it leaves it out, and nothing is held.
     */
    factsAsked?: boolean;
  } = {},
): ExploreIssues {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const named = communityNameIssue(c.name);
  if (named) blocking.push(named);
  if (!c.city?.trim()) blocking.push('no city');
  if (cover && !c.cover_storage_path) blocking.push('no cover');

  const p = parseCommunityProfile(c.profile);
  if (!p) {
    blocking.push(c.profile ? 'profile does not fit the schema' : 'no profile');
    return { blocking, warnings };
  }
  if (!p.ranks?.rows.some((r) => r.group === 'Schools')) blocking.push('no schools');
  if (!p.safety) blocking.push('no Safety');
  if (!p.highway) blocking.push('no highway minutes');
  const links = p.links ?? [];
  if (links.length < MIN_LINKS) blocking.push(`${links.length} links (under ${MIN_LINKS})`);
  const missing = LINK_GROUPS.filter((g) => !links.some((l) => l.group === g));
  if (missing.length > 0) blocking.push(`no ${missing.join(' / ')} links`);

  const facts = (p.facts?.good.length ?? 0) + (p.facts?.watch.length ?? 0);
  if (facts === 0) {
    if (factsAsked === false)
      blocking.push('no facts, and never asked for them (pnpm tour <slug> --steps facts)');
    else warnings.push(factsAsked ? 'no facts: asked, none to print' : 'no facts on the page');
  }

  if (!p.estimate) warnings.push('no own home-value estimate');
  if (!links.some((l) => l.group === 'Homes' && l.label === 'Redfin'))
    warnings.push('no Redfin page known for its city (local-links.ts, place_links)');
  return { blocking, warnings };
}
