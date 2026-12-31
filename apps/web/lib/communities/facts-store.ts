/**
 * `community_facts`: every fact found about a community, as it was found and
 * as a buyer reads it (phase1294; the rows are described in the migration).
 *
 * A city's and a metro area's are kept the same way in tables of their own
 * (`city_facts`, `metro_area_facts`, phase1307): `FACTS_AT` names each level's
 * table and the column that holds its place, and what is said here of a
 * community's rows is so of theirs. Theirs also carry a reviewer's mark
 * (`dropped_at`); a community's marks are `community_facts_dropped`.
 *
 * Relative imports only, so `scripts/admin` can load this without Next's path
 * aliases. Service role: the tables have no policies.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SectionOrNone } from './fact-sections';
import { type FoundFact, type WordedFact, answerId, foundFacts, pageFacts } from './plain-facts';
import { usSpelling } from './us-spelling';
import type { FactsLevel } from './wider-facts';

// biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

/** What asked: the pass of December 23 over the films made before, a community's research, or the facts alone. */
export type AskedBy = 'films-2026-12-23' | 'research' | 'facts';

/** One fact of one answer, whatever place it is a fact of. */
export interface PlaceFact extends FoundFact, WordedFact {
  answer: string;
  asked_by: AskedBy;
  found_at: string;
  worded_at: string | null;
}

export interface FactRow extends PlaceFact {
  community_id: string;
}

/** A row of any level's table: the place is in the column `FACTS_AT` names. */
export interface AnyFactRow extends PlaceFact {
  community_id?: string;
  city_id?: string;
  metro_area_id?: string;
  /** A community's only: the section of its page the fact goes under; null until it is asked (`fact-sections.ts`). */
  section?: SectionOrNone | null;
  /** A city's and an area's only: when a reviewer marked it on /review, and who. */
  dropped_at?: string | null;
  dropped_by?: string | null;
}

/** Each level's table, and its column for the place. */
export const FACTS_AT = {
  community: { table: 'community_facts', id: 'community_id' },
  city: { table: 'city_facts', id: 'city_id' },
  area: { table: 'metro_area_facts', id: 'metro_area_id' },
} as const satisfies Record<FactsLevel, { table: string; id: keyof AnyFactRow }>;

/** The place a row is a fact of. PURE. */
export const placeOf = (level: FactsLevel, row: AnyFactRow): string =>
  row[FACTS_AT[level].id] as string;

/** An answer's facts as rows of a level's table, not worded yet. PURE. */
export function factRowsOf(
  level: FactsLevel,
  placeId: string,
  raw: { good?: unknown; watch?: unknown },
  askedBy: AskedBy,
  foundAt: string,
): AnyFactRow[] {
  const facts = foundFacts(raw);
  const answer = answerId(facts);
  // Only an area's table has a column for the group a fact is in.
  const kept = ({ topic, ...f }: (typeof facts)[number]) =>
    level === 'area' ? { ...f, topic: topic ?? null } : f;
  return facts.map((f) => ({
    [FACTS_AT[level].id]: placeId,
    answer,
    asked_by: askedBy,
    found_at: foundAt,
    ...kept(f),
    plain_side: null,
    plain_line: null,
    plain_why: null,
    left_out: null,
    worded_at: null,
  }));
}

/** A community's. PURE. */
export const factRows = (
  communityId: string,
  raw: { good?: unknown; watch?: unknown },
  askedBy: AskedBy,
  foundAt: string,
): FactRow[] => factRowsOf('community', communityId, raw, askedBy, foundAt) as FactRow[];

/** Kept once: a copy of the same answer leaves the first, and its words, as they are. */
export async function keepFactsOf(
  sb: Db,
  level: FactsLevel,
  rows: readonly AnyFactRow[],
): Promise<void> {
  const { table, id } = FACTS_AT[level];
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + 500), {
      onConflict: `${id},answer,side,place`,
      ignoreDuplicates: true,
    });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

/** A community's. */
export const keepFacts = (sb: Db, rows: readonly FactRow[]): Promise<void> =>
  keepFactsOf(sb, 'community', rows);

/**
 * Every fact of a place that is not of this answer, deleted (phase1342). Owner
 * 2026-12-27, of the facts found by earlier asks once a place is asked by the
 * first production ask: 「旧的不用就删掉」, 「之前的不留」. A place's facts are its
 * newest answer and nothing else; an answer with no fact in it leaves the
 * place with none.
 */
export async function dropOtherAnswersOf(
  sb: Db,
  level: FactsLevel,
  placeId: string,
  answer: string,
): Promise<void> {
  const { table, id } = FACTS_AT[level];
  const { error } = await sb.from(table).delete().eq(id, placeId).neq('answer', answer);
  if (error) throw new Error(`${table}: ${error.message}`);
}

/** Every row kept for one place, every answer. */
export async function readFactsOf(
  sb: Db,
  level: FactsLevel,
  placeId: string,
): Promise<AnyFactRow[]> {
  const { table, id } = FACTS_AT[level];
  const { data, error } = await sb
    .from(table)
    .select('*')
    .eq(id, placeId)
    .order('answer')
    .order('side')
    .order('place');
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as AnyFactRow[];
}

const NONE = { good: [], watch: [] };
const said = (r: PlaceFact) => r.plain_line !== null || r.left_out !== null;
const key = (line: string) => usSpelling(line).trim().toLowerCase();

/** The rows of one place's newest answer: what its page is made from. PURE. */
export function newestAnswer<T extends PlaceFact>(rows: readonly T[]): T[] {
  const at = (r: PlaceFact) => `${new Date(r.found_at).toISOString()} ${r.answer}`;
  const newest = rows.reduce((max, r) => (at(r) > max ? at(r) : max), '');
  return rows.filter((r) => at(r) === newest);
}

/**
 * What a community's page says of its newest answer; null when that answer is
 * not in plain words yet. A line a reviewer dropped on /review stays off,
 * whether it was read as found or as worded. PURE.
 */
export function factsOfPage(rows: readonly PlaceFact[], dropped: readonly string[] = []) {
  const newest = newestAnswer(rows);
  if (newest.length === 0) return NONE;
  if (!newest.every(said)) return null;
  const off = new Set(dropped.map(key));
  return pageFacts(
    newest.filter((r) => !off.has(key(r.line)) && !(r.plain_line && off.has(key(r.plain_line)))),
  );
}

/** What a page built today would say, a fact not in plain words yet as it was found: for /review. PURE. */
export function factsToCome(rows: readonly PlaceFact[]) {
  const newest = newestAnswer(rows);
  return pageFacts(
    newest.map((r) =>
      said(r) ? r : { ...r, plain_side: r.side, plain_line: r.line, plain_why: r.why },
    ),
  );
}

/** The facts still to be put in plain words for a place's page. PURE. */
export const toWord = <T extends PlaceFact>(rows: readonly T[]): T[] =>
  newestAnswer(rows).filter((r) => !said(r));

/**
 * The lines a reviewer marked on a city's or an area's facts, as found and as
 * worded, of every answer: a fact found again in the same words stays off, as
 * a community's does (`community_facts_dropped`). PURE.
 */
export const droppedLines = (rows: readonly AnyFactRow[]): string[] =>
  rows
    .filter((r) => r.dropped_at)
    .flatMap((r) => [r.line, ...(r.plain_line ? [r.plain_line] : [])]);
