/**
 * A city's Facts for its page — Good to know, Trade-off — as a community's
 * page has them (phase1386).
 *
 * A city's facts were kept for /review alone until its ask had a version the
 * owner would put before a buyer: 「好 这个记为v1」 (2026-12-28, phase1384), and
 * of a city's page printing them, 「好」. They are read from `city_facts` as
 * the page is asked for, like the page's hazards and its crime row: a city has
 * no step that writes a page, and a fact a reviewer marks on /review is off
 * the page with the next read.
 *
 * `city_facts` is the service role's (RLS on, no policy): what leaves here is
 * only what a page prints.
 */
import {
  type AnyFactRow,
  droppedLines,
  factsOfPage,
  readFactsOf,
} from '@/lib/communities/facts-store';
import type { CommunityFacts } from '@percho/shared/community-profile';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * What a city's page says of the rows kept for it: its newest answer, without
 * the lines a reviewer marked and the ones the rules keep off; nothing when
 * that leaves no fact, or the answer is not in plain words yet. PURE.
 */
export function cityPageFacts(rows: readonly AnyFactRow[]): CommunityFacts | undefined {
  const facts = factsOfPage(rows, droppedLines(rows));
  return facts && facts.good.length + facts.watch.length > 0 ? facts : undefined;
}

/** The Facts of one city's page, read with the service role. */
export async function fetchCityFacts(
  // biome-ignore lint/suspicious/noExplicitAny: `readFactsOf` takes the web's typed client and the scripts' untyped one
  service: SupabaseClient<any>,
  cityId: string,
): Promise<CommunityFacts | undefined> {
  return cityPageFacts(await readFactsOf(service, 'city', cityId));
}
