/**
 * `community_facts`: every fact found about a community, as it was found and
 * as a buyer reads it (phase1294; the rows are described in the migration).
 *
 * Relative imports only, so `scripts/admin` can load this without Next's path
 * aliases. Service role: the table has no policies.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { type FoundFact, type WordedFact, answerId, foundFacts, pageFacts } from './plain-facts';

/** What asked: the pass of December 23 over the films made before, a community's research, or the facts alone. */
export type AskedBy = 'films-2026-12-23' | 'research' | 'facts';

export interface FactRow extends FoundFact, WordedFact {
  community_id: string;
  answer: string;
  asked_by: AskedBy;
  found_at: string;
  worded_at: string | null;
}

/** An answer's facts as rows, not worded yet. PURE. */
export function factRows(
  communityId: string,
  raw: { good?: unknown; watch?: unknown },
  askedBy: AskedBy,
  foundAt: string,
): FactRow[] {
  const facts = foundFacts(raw);
  const answer = answerId(facts);
  return facts.map((f) => ({
    community_id: communityId,
    answer,
    asked_by: askedBy,
    found_at: foundAt,
    ...f,
    plain_side: null,
    plain_line: null,
    plain_why: null,
    left_out: null,
    worded_at: null,
  }));
}

/** Kept once: a copy of the same answer leaves the first, and its words, as they are. */
export async function keepFacts(
  // biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
  sb: SupabaseClient<any>,
  rows: readonly FactRow[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb.from('community_facts').upsert(rows.slice(i, i + 500), {
      onConflict: 'community_id,answer,side,place',
      ignoreDuplicates: true,
    });
    if (error) throw new Error(`community_facts: ${error.message}`);
  }
}

const NONE = { good: [], watch: [] };
const said = (r: FactRow) => r.plain_line !== null || r.left_out !== null;
const key = (line: string) => line.trim().toLowerCase();

/** The rows of one community's newest answer: what its page is made from. PURE. */
export function newestAnswer(rows: readonly FactRow[]): FactRow[] {
  const at = (r: FactRow) => `${new Date(r.found_at).toISOString()} ${r.answer}`;
  const newest = rows.reduce((max, r) => (at(r) > max ? at(r) : max), '');
  return rows.filter((r) => at(r) === newest);
}

/**
 * What a community's page says of its newest answer; null when that answer is
 * not in plain words yet. A line a reviewer dropped on /review stays off,
 * whether it was read as found or as worded. PURE.
 */
export function factsOfPage(rows: readonly FactRow[], dropped: readonly string[] = []) {
  const newest = newestAnswer(rows);
  if (newest.length === 0) return NONE;
  if (!newest.every(said)) return null;
  const off = new Set(dropped.map(key));
  return pageFacts(
    newest.filter((r) => !off.has(key(r.line)) && !(r.plain_line && off.has(key(r.plain_line)))),
  );
}

/** What a page built today would say, a fact not in plain words yet as it was found: for /review. PURE. */
export function factsToCome(rows: readonly FactRow[]) {
  const newest = newestAnswer(rows);
  return pageFacts(
    newest.map((r) =>
      said(r) ? r : { ...r, plain_side: r.side, plain_line: r.line, plain_why: r.why },
    ),
  );
}

/** The facts still to be put in plain words for these communities' pages. PURE. */
export const toWord = (rows: readonly FactRow[]): FactRow[] =>
  newestAnswer(rows).filter((r) => !said(r));
