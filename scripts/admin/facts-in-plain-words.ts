/**
 * Puts the facts of the communities a page is being built for in plain words
 * (phase1276), and keeps the words beside each fact in `community_facts`
 * (phase1294). The rules and the two prompts are `lib/communities/plain-facts.ts`.
 *
 * On the Codex plan, about forty facts a run. A run that fails leaves its
 * facts as they were: the caller keeps what their pages have, and the next
 * build asks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { type FactRow, toWord } from '../../apps/web/lib/communities/facts-store.js';
import { wordFacts } from '../../apps/web/lib/communities/plain-facts.js';
import { RESEARCH_CODEX_MODEL, runCodex } from '../../apps/web/lib/insights/codex.js';

const A_RUN = 40;
const AT_ONCE = 4;

/** Words `rows` in place and in the table, for the communities named in `names` (id → name). */
export async function wordRows(
  sb: SupabaseClient,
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
