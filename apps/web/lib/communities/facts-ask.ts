/**
 * A community's facts asked for by themselves, and put in plain words
 * (phase1296).
 *
 * Until then they were asked for inside the research, beside twenty places.
 * Owner, 2026-12-25: 「如果是的话我们可以把这一把单独做 不放在research里 因为现在
 * 不走api 花费不是主要问题 质量好更重要」. On ten communities asked both ways
 * (`/demos/facts-alone-v1`) 80 of 85 facts asked alone were wholly as their
 * page has them, against 61 of 79, and a blind judge took the list asked
 * alone in twenty of twenty.
 *
 * On the Codex plan, so on the Mac alone: nothing on Vercel may call this.
 * What is found is kept in `community_facts` (`facts-store.ts`); the ask is
 * `buildFactsPrompt`, the wording `wordFacts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { stamp } from '../content/stamps';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import { type FactRow, factRows, keepFacts, toWord } from './facts-store';
import { buildFactsPrompt } from './own-lines';
import { wordFacts } from './plain-facts';

// biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

export interface FactsPlace {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  website: string | null;
}

/** Asks, keeps what is found and returns it; one Codex run, about 17k tokens and a minute. */
export async function askForFacts(
  sb: Db,
  place: FactsPlace,
  { keep = true } = {},
): Promise<{ rows: FactRow[]; seconds: number; tokens: number | null }> {
  const run = await runCodex(buildFactsPrompt(place), {
    model: RESEARCH_CODEX_MODEL,
    label: `facts ${place.id}`,
    place: place.name,
    listed: false,
  });
  const start = run.text.indexOf('{');
  const end = run.text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON in the answer');
  const rows = factRows(
    place.id,
    JSON.parse(run.text.slice(start, end + 1)),
    'facts',
    new Date().toISOString(),
  );
  if (keep) {
    await keepFacts(sb, rows);
    await stamp(sb, { level: 'community', placeId: place.id, model: RESEARCH_CODEX_MODEL }, [
      'facts.ask',
    ]);
  }
  return { rows, seconds: run.seconds, tokens: run.tokens };
}

/**
 * The facts of a community about to be filmed: asked for once, and in plain
 * words before a reviewer reads them. One whose facts were only ever found
 * inside a research is asked again, alone.
 */
export async function factsForFilm(sb: Db, place: FactsPlace): Promise<void> {
  const { count, error } = await sb
    .from('community_facts')
    .select('answer', { count: 'exact', head: true })
    .eq('community_id', place.id)
    .eq('asked_by', 'facts');
  if (error) throw new Error(`community_facts: ${error.message}`);
  if (count) return;
  const { rows } = await askForFacts(sb, place);
  await wordRows(sb, new Map([[place.id, rows]]), new Map([[place.id, place.name]]));
}

const A_RUN = 40;
const AT_ONCE = 4;

/** Words `rows` in place and in the table, for the communities named in `names` (id → name). */
export async function wordRows(
  sb: Db,
  rows: ReadonlyMap<string, FactRow[]>,
  names: ReadonlyMap<string, string>,
): Promise<void> {
  const todo = [...names].flatMap(([id, name]) =>
    toWord(rows.get(id) ?? []).map((row) => ({ row, neighbourhood: name })),
  );
  if (todo.length === 0) return;
  console.log(`${todo.length} facts to put in plain words`);
  const runs: (typeof todo)[] = [];
  for (let i = 0; i < todo.length; i += A_RUN) runs.push(todo.slice(i, i + A_RUN));
  const one = async (some: typeof todo) => {
    const words = await wordFacts(
      some.map(({ row, neighbourhood }, i) => ({ id: `f${i + 1}`, neighbourhood, fact: row })),
      async (prompt) =>
        (
          await runCodex(prompt, {
            model: RESEARCH_CODEX_MODEL,
            search: false,
            label: 'facts in plain words',
            listed: false,
          })
        ).text,
    );
    const at = new Date().toISOString();
    const done = some.flatMap(({ row }, i) => {
      const w = words.get(`f${i + 1}`);
      return w ? [Object.assign(row, w, { worded_at: at })] : [];
    });
    const { error } = await sb
      .from('community_facts')
      .upsert(done, { onConflict: 'community_id,answer,side,place' });
    if (error) throw new Error(`community_facts: ${error.message}`);
    for (const placeId of new Set(done.map((row) => row.community_id)))
      await stamp(sb, { level: 'community', placeId, model: RESEARCH_CODEX_MODEL }, [
        'facts.words',
      ]);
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
}
