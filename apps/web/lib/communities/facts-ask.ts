/**
 * A place's facts asked for by themselves, and put in plain words: a
 * community's (phase1296), a city's and a metro area's (phase1307).
 *
 * Until phase1296 a community's were asked for inside its research, beside
 * twenty places. Owner, 2026-12-25: 「如果是的话我们可以把这一把单独做 不放在
 * research里 因为现在不走api 花费不是主要问题 质量好更重要」. On ten communities
 * asked both ways (`/demos/facts-alone-v1`) 80 of 85 facts asked alone were
 * wholly as their page has them, against 61 of 79, and a blind judge took the
 * list asked alone in twenty of twenty.
 *
 * Since phase1307 the ask is a STEP of a film's run (`tour-steps/facts.ts`,
 * `pnpm tour <slug> --steps facts`), after the research, whether that research
 * was made in this run or carried from an earlier one — it had been a call
 * inside `runResearch`, so a community researched first and taken to a board
 * later was never asked alone. `factsOnce` is what the step does: ask if the
 * place was never asked alone, then word whatever of its newest answer is not
 * in plain words.
 *
 * "Asked" is on record two ways, and `factsAsked` reads both: rows the ask
 * kept (`asked_by = 'facts'`), or — when it found nothing to keep — the stamp
 * the ask writes as it ends (`content_stamps`, the level's facts track at a
 * version that asks alone). A page with no facts is held back unless one of them is there
 * (`exploreIssues`). An ask that failed leaves neither, so the next run of the
 * step asks again.
 *
 * On the Codex plan, so on the Mac alone: nothing on Vercel may call this.
 * What is found is kept in the level's table (`facts-store.ts`); the asks are
 * `buildFactsPrompt` (`own-lines.ts`) and the two of `wider-facts.ts`, the
 * wording `wordFacts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { stamp } from '../content/stamps';
import type { TrackKey } from '../content/versions';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import { readByIds } from '../supabase/paginate';
import { keepSections, sortFacts } from './fact-sections';
import { keepTiers, sortUnsorted, tierFacts } from './fact-tiers';
import { buildFactsCheckPrompt, checkedFacts, factsToCheck } from './facts-check';
import {
  type AnyFactRow,
  FACTS_AT,
  type FactRow,
  dropOtherAnswersOf,
  factRowsOf,
  keepFactsOf,
  newestAnswer,
  readFactsOf,
  toWord,
} from './facts-store';
import { buildFactsPrompt } from './own-lines';
import { answerId, foundFacts, wordFacts, wordedAsFound } from './plain-facts';
import { type FactsLevel, areaAnswer, scoresPlaced } from './wider-facts';

// biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

/**
 * The track a level's facts stand on (`lib/content/versions.ts`). How they are
 * asked for and how they are put in plain words are one thing, on one track
 * (owner 2026-12-26; two tracks until phase1315). The ask writes the stamp:
 * the wording that follows it is the same making of the part.
 */
export const FACTS_TRACK = {
  community: 'facts',
  city: 'city.facts',
  area: 'area.facts',
} as const satisfies Record<FactsLevel, TrackKey>;

/**
 * The version of its track from which a level's facts are asked for alone:
 * the first, at every level. A community's drafts before its first version
 * (some found inside a research) stand on 0 (phase1342), so a stamp of 1 or
 * later says the place was asked by itself.
 */
export const ASKED_ALONE_FROM: Record<FactsLevel, number> = {
  community: 1,
  city: 1,
  area: 1,
};

/** How the ledger names an ask (`~/.config/percho/codex-ledger.jsonl`); a community's as it was. */
const LABEL: Record<FactsLevel, string> = {
  community: 'facts',
  city: 'city facts',
  area: 'area facts',
};

export interface FactsPlace {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  website: string | null;
}

/**
 * One ask of a level: the prompt's answer as rows, kept unless told not to,
 * in plain words as the ask wrote them (phase1316 — owner 2026-12-26: 「v4是
 * 白话版 … facts要一步到位」; until then the wording waited for the place's page
 * or its film's step, and 915 communities asked in one batch held facts as
 * found). One searching Codex run, then the run that holds each fact against
 * its page: about 37k tokens for a community, 55k for a city, 75k for a metro
 * area. An answer with no fact in it is an answer: nothing is kept, and the
 * stamp says it was asked.
 */
export async function askFactsOf(
  sb: Db,
  level: FactsLevel,
  place: { id: string; name: string; city?: string | null; state?: string | null },
  prompt: string,
  {
    keep: toKeep = true,
    sections = true,
    reasoning,
    moreThan,
  }: {
    keep?: boolean;
    sections?: boolean;
    reasoning?: 'medium' | 'high';
    /** A place asked again, whose page has this many: an answer with no more of them is not kept (phase1698). */
    moreThan?: number;
  } = {},
): Promise<{
  rows: AnyFactRow[];
  seconds: number;
  tokens: number | null;
  /** What the check against the pages did. */
  checked?: { fixed: number; dropped: number; closed: number };
}> {
  const run = await runCodex(prompt, {
    model: RESEARCH_CODEX_MODEL,
    label: `${LABEL[level]} ${place.id}`,
    place: place.name,
    listed: false,
    ...(reasoning ? { reasoning } : {}),
  });
  const start = run.text.indexOf('{');
  const end = run.text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON in the answer');
  const answered = JSON.parse(run.text.slice(start, end + 1));
  // A city's test scores go under the list their numbers say, not the one the ask chose (phase1393).
  // An area's answer is one list, each fact with its group and its side (`areaAnswer`).
  const raw =
    level === 'city' ? scoresPlaced(answered) : level === 'area' ? areaAnswer(answered) : answered;
  const at = new Date().toISOString();
  let rows = factRowsOf(level, place.id, raw, 'facts', at);
  let seconds = run.seconds;
  let tokens = run.tokens;
  let checked: { fixed: number; dropped: number; closed: number } | undefined;
  // A community's ask writes each fact in plain words itself (`buildFactsPrompt`,
  // phase1325): its words are the row's plain words, and nothing is asked again.
  // A city's does the same since its first version (`buildCityFactsPrompt`,
  // phase1384), and a metro area's since its own (`buildAreaFactsPrompt`, phase1399).
  wordedAsFound(rows as never, raw, at);
  // Then each is held against its page (`facts-check.ts`, phase1342): a second
  // run, which reads. An ask whose check fails is not kept: the place stays unasked.
  const asked = factsToCheck(rows as FactRow[]);
  if (asked.length > 0) {
    const check = await runCodex(
      buildFactsCheckPrompt(
        place,
        asked.map(({ id, row }) => ({
          id,
          side: row.plain_side as 'good' | 'watch',
          line: row.plain_line as string,
          why: row.plain_why as string,
          source: row.source,
        })),
        level,
      ),
      {
        model: RESEARCH_CODEX_MODEL,
        label: `${LABEL[level]} check ${place.id}`,
        place: place.name,
        listed: false,
      },
    );
    const held = checkedFacts(rows as FactRow[], asked, check.text);
    rows = held.rows;
    checked = { fixed: held.fixed, dropped: held.dropped, closed: held.closed };
    seconds += check.seconds;
    tokens = tokens === null || check.tokens === null ? null : tokens + check.tokens;
  }
  const printed = rows.filter((r) => r.left_out === null && r.plain_line).length;
  const keep = toKeep && (moreThan === undefined || printed > moreThan);
  // A community's facts are each given the section of its page they go under
  // (`fact-sections.ts`, phase1530): a small run, nothing searched. An ask it
  // fails for is kept all the same, its facts without a section and its place
  // without that stamp — `facts:sections --missing` asks again. A batch leaves
  // them to that command (`sections: false`).
  let sorted = false;
  if (sections && level === 'community' && rows.length > 0) {
    try {
      sorted = (await sortFacts(place, rows)).unanswered === 0;
    } catch (err) {
      console.warn(`[facts] ${place.name}: sections not asked:`, (err as Error).message);
    }
  }
  // And at every level the head of the three it is drawn under (`fact-tiers.ts`,
  // phase1564), a small run of its own and kept apart from the facts as the
  // sections are. Where it failed, `wordRowsOf` asks again, and the week's job.
  let headed = false;
  if (rows.length > 0) {
    try {
      headed = (await tierFacts(level, place, rows)).unanswered === 0;
    } catch (err) {
      console.warn(`[facts] ${place.name}: heads not asked:`, (err as Error).message);
    }
  }
  if (keep) {
    // The sections are written after the facts, by themselves (phase1530.2):
    // a section that cannot be written never costs a place its facts.
    await keepFactsOf(
      sb,
      level,
      rows.map(({ section: _later, tier: _head, tier_rank: _place, ...row }) => row),
    );
    // A community has its newest answer and no other (owner 2026-12-27: 「之前的
    // 不留」): what earlier asks found of it is deleted as this one is kept. A
    // city's likewise (owner 2026-12-28, of the first ask's facts: replaced as
    // each city is asked again), and an area's, whose draft he refused with the city's.
    await dropOtherAnswersOf(sb, level, place.id, answerId(foundFacts(raw)));
    if (sorted) {
      try {
        await keepSections(sb, place.id, rows);
      } catch (err) {
        sorted = false;
        console.warn(`[facts] ${place.name}: sections not kept:`, (err as Error).message);
      }
    }
    if (headed) {
      try {
        await keepTiers(sb, level, place.id, rows);
      } catch (err) {
        headed = false;
        console.warn(`[facts] ${place.name}: heads not kept:`, (err as Error).message);
      }
    }
    await stamp(sb, { level, placeId: place.id, model: RESEARCH_CODEX_MODEL }, [
      FACTS_TRACK[level],
      ...(sorted ? (['facts.section'] as const) : []),
      ...(headed ? (['facts.tier'] as const) : []),
    ]);
  }
  return { rows, seconds, tokens, ...(checked ? { checked } : {}) };
}

/** A community's ask. */
export async function askForFacts(
  sb: Db,
  place: FactsPlace,
  opts: Parameters<typeof askFactsOf>[4] = {},
): Promise<{
  rows: FactRow[];
  seconds: number;
  tokens: number | null;
  checked?: { fixed: number; dropped: number; closed: number };
}> {
  const asked = await askFactsOf(sb, 'community', place, buildFactsPrompt(place), opts);
  return { ...asked, rows: asked.rows as FactRow[] };
}

/**
 * Whether a place was ever asked for its facts alone: an answer kept, or the
 * ask's stamp where the answer held nothing.
 */
export async function factsAsked(sb: Db, level: FactsLevel, placeId: string): Promise<boolean> {
  const { table, id } = FACTS_AT[level];
  const kept = await sb
    .from(table)
    .select('answer', { count: 'exact', head: true })
    .eq(id, placeId)
    .eq('asked_by', 'facts');
  if (kept.error) throw new Error(`${table}: ${kept.error.message}`);
  if (kept.count) return true;
  const stamped = await sb
    .from('content_stamps')
    .select('id', { count: 'exact', head: true })
    .eq('level', level)
    .eq('place_id', placeId)
    .eq('track', FACTS_TRACK[level])
    .gte('version', ASKED_ALONE_FROM[level]);
  if (stamped.error) throw new Error(`content_stamps: ${stamped.error.message}`);
  return Boolean(stamped.count);
}

/** Of these places, the ones ever asked alone: `factsAsked` for many at once (the audit of every page). */
export async function factsAskedAmong(
  sb: Db,
  level: FactsLevel,
  placeIds: readonly string[],
): Promise<Set<string>> {
  const { table, id } = FACTS_AT[level];
  const kept = await readByIds<Record<string, string>>(placeIds, (batch, from, to) =>
    sb
      .from(table)
      .select(id)
      .in(id, batch)
      .eq('asked_by', 'facts')
      .order(id)
      .order('answer')
      .order('side')
      .order('place')
      .range(from, to),
  );
  const stamped = await readByIds<{ place_id: string }>(placeIds, (batch, from, to) =>
    sb
      .from('content_stamps')
      .select('place_id')
      .eq('level', level)
      .eq('track', FACTS_TRACK[level])
      .gte('version', ASKED_ALONE_FROM[level])
      .in('place_id', batch)
      .order('id')
      .range(from, to),
  );
  return new Set([...kept.map((r) => r[id] as string), ...stamped.map((r) => r.place_id)]);
}

/** What the step did for one place. */
export interface FactsDone {
  /** False: it had been asked alone before, and was not asked again. */
  asked: boolean;
  /** The facts of its newest answer. */
  found: number;
  /** Of those, the ones in plain words now. */
  worded: number;
}

/** How many of a place's newest answer there are, and how many are in plain words. PURE. */
export function factsDone(rows: readonly AnyFactRow[], asked: boolean): FactsDone {
  const found = newestAnswer(rows).length;
  return { asked, found, worded: found - toWord(rows).length };
}

/**
 * A place's facts, for its film's run: asked for once, and in plain words
 * before a reviewer reads them. A community whose facts were only ever found
 * inside a research is asked again, alone. The prompt is built only when the
 * place has to be asked.
 */
export async function factsOnce(
  sb: Db,
  level: FactsLevel,
  place: { id: string; name: string },
  prompt: () => string | Promise<string>,
): Promise<FactsDone> {
  const before = await factsAsked(sb, level, place.id);
  if (!before) await askFactsOf(sb, level, place, await prompt());
  const rows = await readFactsOf(sb, level, place.id);
  await wordRowsOf(sb, level, new Map([[place.id, rows]]), new Map([[place.id, place.name]]));
  return factsDone(rows, !before);
}

const A_RUN = 40;
const AT_ONCE = 4;

/**
 * Words `rows` in place and in the level's table, for the places named in
 * `names` (id → name), and says how many tokens of the plan it took. With
 * `keep` false they are worded in place only: for a trial that writes nothing.
 * Kept, a place left with a printed fact under no head is sorted too
 * (`sortUnsorted`): whatever asks or words facts comes through here.
 */
export async function wordRowsOf(
  sb: Db,
  level: FactsLevel,
  rows: ReadonlyMap<string, AnyFactRow[]>,
  names: ReadonlyMap<string, string>,
  { keep = true } = {},
): Promise<number> {
  const { table, id } = FACTS_AT[level];
  const todo = [...names].flatMap(([place, name]) =>
    toWord(rows.get(place) ?? []).map((row) => ({ row, neighbourhood: name })),
  );
  let tokens = 0;
  if (todo.length > 0) console.log(`${todo.length} facts to put in plain words`);
  const runs: (typeof todo)[] = [];
  for (let i = 0; i < todo.length; i += A_RUN) runs.push(todo.slice(i, i + A_RUN));
  const one = async (some: typeof todo) => {
    const words = await wordFacts(
      some.map(({ row, neighbourhood }, i) => ({
        id: `f${i + 1}`,
        neighbourhood,
        fact: row,
      })),
      async (prompt) => {
        const run = await runCodex(prompt, {
          model: RESEARCH_CODEX_MODEL,
          search: false,
          label: `${LABEL[level]} in plain words`,
          listed: false,
        });
        tokens += run.tokens ?? 0;
        return run.text;
      },
      level,
    );
    const at = new Date().toISOString();
    const done = some.flatMap(({ row }, i) => {
      const w = words.get(`f${i + 1}`);
      return w ? [Object.assign(row, w, { worded_at: at })] : [];
    });
    if (keep && done.length > 0) {
      const { error } = await sb
        .from(table)
        .upsert(done, { onConflict: `${id},answer,side,place` });
      if (error) throw new Error(`${table}: ${error.message}`);
    }
    console.log(`  ${done.length} of ${some.length} worded`);
  };
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let some = runs.shift(); some; some = runs.shift()) {
        try {
          await one(some);
        } catch (err) {
          console.warn(`  not worded: ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  if (keep) {
    const places = [...names];
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let p = places.shift(); p; p = places.shift())
          await sortUnsorted(
            sb,
            level,
            { id: p[0], name: p[1] },
            newestAnswer(rows.get(p[0]) ?? []),
          );
      }),
    );
  }
  return tokens;
}

/** A community's. */
export async function wordRows(
  sb: Db,
  rows: ReadonlyMap<string, FactRow[]>,
  names: ReadonlyMap<string, string>,
): Promise<void> {
  await wordRowsOf(sb, 'community', rows, names);
}
