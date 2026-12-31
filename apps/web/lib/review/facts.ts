/**
 * A community's facts beside its photos on /review (phase1288; owner
 * 2026-12-25: 「admin review的时候也可以加上facts」): what they are, and what
 * becomes of one a reviewer marks.
 *
 * The page's facts are written when a film's `explore` step runs, which is
 * after its board is passed. So a community with facts on its page is shown
 * those, and one whose film is not on show yet is shown what its page will be
 * built from: the newest answer in `community_facts`, in plain words where
 * they are written (`facts-store.ts`).
 *
 * A city's and a metro area's facts are shown the same way since phase1307,
 * from their own tables. They are on no page yet, so there is nothing to take
 * off one: a fact marked is marked on its row (`dropped_at`), and stays out of
 * this list and of any page built later, found again in the same words or not.
 */
import {
  type AnyFactRow,
  FACTS_AT,
  type FactRow,
  droppedLines,
  factsToCome,
  newestAnswer,
  placeOf,
} from '@/lib/communities/facts-store';
import type { OwnLines } from '@/lib/communities/own-lines';
import { usSpelling } from '@/lib/communities/us-spelling';
import type { FactsLevel } from '@/lib/communities/wider-facts';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import type { Json } from '@/lib/supabase/database.types';

/** A fact, with its Chinese for a reviewer who reads in it (`chinese.ts`). It is answered by its English. */
export type BoardFact = OwnLines['good'][number] & { zh?: { line?: string; why?: string } };

export interface BoardFacts {
  good: BoardFact[];
  watch: BoardFact[];
  /** On the community's page now; else they go on it once the board is passed. */
  onPage: boolean;
  /** A city's or a metro area's: kept, and on no page yet. */
  kept?: true;
}

type Of = {
  id: string;
  /** A board's kind is its film's; one read before phase1303 is a community's. */
  kind?: string;
  community_id: string | null;
  city_id?: string | null;
  metro_area_id?: string | null;
  run_id: string;
  state: string;
};

/** The level and place of a city's or a metro area's board; null for a community's. */
function widerOf(b: Of): { level: Exclude<FactsLevel, 'community'>; place: string } | null {
  if (b.kind === 'city' && b.city_id) return { level: 'city', place: b.city_id };
  if (b.kind === 'area' && b.metro_area_id) return { level: 'area', place: b.metro_area_id };
  return null;
}

/**
 * A level's table and its column for the place, typed as the city's: the two
 * are column-for-column mirrors, and supabase-js types a query from one table
 * name (as `tour-steps/scope.ts` does for the film tables).
 */
const widerTable = (level: Exclude<FactsLevel, 'community'>) => ({
  table: FACTS_AT[level].table as 'city_facts',
  id: FACTS_AT[level].id as 'city_id',
});

/** Every row kept for these cities or metro areas, by place. */
async function widerRows(
  sb: TourDb,
  level: Exclude<FactsLevel, 'community'>,
  places: string[],
): Promise<Map<string, AnyFactRow[]>> {
  const out = new Map<string, AnyFactRow[]>();
  if (places.length === 0) return out;
  const { table, id } = widerTable(level);
  const { data, error } = await sb.from(table).select('*').in(id, places);
  if (error) throw new Error(error.message);
  for (const row of (data ?? []) as AnyFactRow[]) {
    const place = placeOf(level, row);
    out.set(place, [...(out.get(place) ?? []), row]);
  }
  return out;
}

/** A city's or an area's facts as a reviewer is shown them: the newest answer's, less the marked. PURE. */
export function widerFacts(rows: readonly AnyFactRow[]): BoardFacts | null {
  const kept = withoutDropped(factsToCome(rows), droppedLines(rows));
  return kept ? { ...kept, onPage: false, kept: true } : null;
}

/** A line marked before its page was spelled the American way is still that line. */
const keyOf = (line: string) => usSpelling(line).trim().toLowerCase();
const count = (f: OwnLines) => f.good.length + f.watch.length;

/** The facts a reviewer has not dropped; null when none is left. PURE. */
export function withoutDropped(facts: OwnLines, dropped: Iterable<string>): OwnLines | null {
  const out = new Set([...dropped].map(keyOf));
  const kept = {
    good: facts.good.filter((f) => !out.has(keyOf(f.line))),
    watch: facts.watch.filter((f) => !out.has(keyOf(f.line))),
  };
  return count(kept) > 0 ? kept : null;
}

/** Every fact of these boards' communities by board id, the dropped ones too. */
async function allFacts(sb: TourDb, boards: readonly Of[]): Promise<Map<string, BoardFacts>> {
  const of = boards.filter((b) => b.community_id);
  if (of.length === 0) return new Map();
  const [pages, kept] = await Promise.all([
    sb
      .from('communities')
      .select('id, facts:profile->facts')
      .in(
        'id',
        of.map((b) => b.community_id as string),
      ),
    sb
      .from('community_facts')
      .select('*')
      .in(
        'community_id',
        of.filter((b) => b.state !== 'show').map((b) => b.community_id as string),
      ),
  ]);
  if (pages.error) throw new Error(pages.error.message);
  if (kept.error) throw new Error(kept.error.message);
  const onPage = new Map(
    (pages.data as unknown as Array<{ id: string; facts: OwnLines | null }>).map((c) => [
      c.id,
      c.facts,
    ]),
  );
  const found = new Map<string, FactRow[]>();
  for (const row of kept.data as FactRow[])
    found.set(row.community_id, [...(found.get(row.community_id) ?? []), row]);
  const out = new Map<string, BoardFacts>();
  for (const b of of) {
    const page = onPage.get(b.community_id as string);
    const facts =
      page ?? (b.state === 'show' ? null : factsToCome(found.get(b.community_id as string) ?? []));
    if (facts && count(facts) > 0) {
      out.set(b.id, { good: facts.good, watch: facts.watch, onPage: Boolean(page) });
    }
  }
  return out;
}

async function droppedOf(sb: TourDb, communityIds: string[]): Promise<Map<string, string[]>> {
  if (communityIds.length === 0) return new Map();
  const { data, error } = await sb
    .from('community_facts_dropped')
    .select('community_id, line')
    .in('community_id', communityIds);
  if (error) throw new Error(error.message);
  const out = new Map<string, string[]>();
  for (const d of data ?? []) out.set(d.community_id, [...(out.get(d.community_id) ?? []), d.line]);
  return out;
}

/** What a reviewer is shown, by board id: a page of boards at most. */
export async function readFacts(
  sb: TourDb,
  boards: readonly Of[],
): Promise<Map<string, BoardFacts>> {
  const [facts, dropped] = await Promise.all([
    allFacts(sb, boards),
    droppedOf(
      sb,
      boards.flatMap((b) => b.community_id ?? []),
    ),
  ]);
  const out = new Map<string, BoardFacts>();
  for (const b of boards) {
    const all = facts.get(b.id);
    const kept = all && withoutDropped(all, dropped.get(b.community_id as string) ?? []);
    if (all && kept) out.set(b.id, { ...kept, onPage: all.onPage });
  }
  for (const level of ['city', 'area'] as const) {
    const of = boards.flatMap((b) => {
      const w = widerOf(b);
      return w?.level === level ? [{ id: b.id, place: w.place }] : [];
    });
    const rows = await widerRows(sb, level, [...new Set(of.map((b) => b.place))]);
    for (const b of of) {
      const shown = widerFacts(rows.get(b.place) ?? []);
      if (shown) out.set(b.id, shown);
    }
  }
  return out;
}

/**
 * A city's or an area's facts a reviewer marked: marked on their rows. False,
 * and nothing done, when a line is not among the ones shown — the place was
 * asked again since the page was opened.
 */
async function dropWider(
  sb: TourDb,
  { level, place }: { level: Exclude<FactsLevel, 'community'>; place: string },
  by: string,
  lines: readonly string[],
): Promise<boolean> {
  const { table, id } = widerTable(level);
  const rows = (await widerRows(sb, level, [place])).get(place) ?? [];
  const gone = new Set(droppedLines(rows).map(keyOf));
  // A fact is shown by its plain words where they are written, else as found.
  const shown = new Map(newestAnswer(rows).map((r) => [keyOf(r.plain_line ?? r.line), r]));
  if (lines.some((l) => !shown.has(keyOf(l)) && !gone.has(keyOf(l)))) return false;
  const at = new Date().toISOString();
  for (const k of new Set(lines.map(keyOf))) {
    const row = shown.get(k);
    if (!row || row.dropped_at) continue;
    const { error } = await sb
      .from(table)
      .update({ dropped_at: at, dropped_by: by })
      .eq(id, place)
      .eq('answer', row.answer)
      .eq('side', row.side)
      .eq('place', row.place);
    if (error) throw new Error(error.message);
  }
  return true;
}

/**
 * These lines off the community's page, and off every page built for it after.
 * The list comes first: should the page fail to be written, the next build
 * leaves them out, and asking again does no harm. False, and nothing done,
 * when a line is no longer the community's: the page was built again since
 * the reviewer opened it, and the fact stands there in other words.
 */
export async function dropFacts(
  sb: TourDb,
  board: Of,
  by: string,
  lines: readonly string[],
): Promise<boolean> {
  const wider = widerOf(board);
  if (wider) return dropWider(sb, wider, by, lines);
  const community = board.community_id;
  if (!community) return false;
  const [all, before] = await Promise.all([allFacts(sb, [board]), droppedOf(sb, [community])]);
  const facts = all.get(board.id);
  const known = new Map(
    (['good', 'watch'] as const).flatMap((side) =>
      (facts?.[side] ?? []).map((f) => [keyOf(f.line), { ...f, side }] as const),
    ),
  );
  const gone = new Set((before.get(community) ?? []).map(keyOf));
  if (lines.some((l) => !known.has(keyOf(l)) && !gone.has(keyOf(l)))) return false;
  const rows = [...new Set(lines.map(keyOf))].flatMap((k) => {
    const f = known.get(k);
    return f && !gone.has(k)
      ? [
          {
            community_id: community,
            line: f.line,
            side: f.side,
            why: f.why,
            source: f.source,
            dropped_by: by,
          },
        ]
      : [];
  });
  if (rows.length > 0) {
    const { error } = await sb
      .from('community_facts_dropped')
      .upsert(rows, { onConflict: 'community_id,line', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  if (!facts?.onPage) return true;
  const { data, error } = await sb
    .from('communities')
    .select('profile')
    .eq('id', community)
    .single();
  if (error) throw new Error(error.message);
  const { facts: _was, ...rest } = (data.profile ?? {}) as { facts?: OwnLines };
  const kept = withoutDropped(facts, [...gone, ...lines]);
  const written = await sb
    .from('communities')
    .update({ profile: (kept ? { ...rest, facts: kept } : rest) as unknown as Json })
    .eq('id', community);
  if (written.error) throw new Error(written.error.message);
  return true;
}
