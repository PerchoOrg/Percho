/**
 * The facts of the communities a page is being built for, in plain words
 * (phase1276; the rules and the two prompts are `lib/communities/plain-facts.ts`).
 *
 * On the Codex plan, ten communities a run. An answer is kept on this Mac by
 * what it was made from, so a page rebuilt from the same research asks for
 * nothing. A run that fails leaves its communities out: the caller keeps what
 * their pages have, and the next build asks again.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { OwnLines } from '../../apps/web/lib/communities/own-lines.js';
import {
  type FactsToPlain,
  factsKey,
  inPlainWords,
} from '../../apps/web/lib/communities/plain-facts.js';
import { RESEARCH_CODEX_MODEL, runCodex } from '../../apps/web/lib/insights/codex.js';

const DIR = join(homedir(), '.config', 'percho');
const FILE = join(DIR, 'facts-plain.json');
const A_RUN = 10;
const AT_ONCE = 4;

type Kept = Record<string, OwnLines>;
const load = (): Kept => (existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Kept) : {});

/** Read again before it is written: films are made five at a time, each building a page. */
function keep(more: Kept): void {
  mkdirSync(DIR, { recursive: true });
  const part = `${FILE}.${process.pid}`;
  writeFileSync(part, `${JSON.stringify({ ...load(), ...more }, null, 1)}\n`);
  renameSync(part, FILE);
}

export async function factsInPlainWords(
  all: readonly FactsToPlain[],
): Promise<Map<string, OwnLines>> {
  const kept = load();
  const out = new Map<string, OwnLines>();
  const todo: FactsToPlain[] = [];
  for (const c of all) {
    const had = kept[factsKey(c)];
    if (had) out.set(c.slug, had);
    else todo.push(c);
  }
  if (todo.length === 0) return out;
  console.log(`facts of ${todo.length} communities to put in plain words`);
  const runs: FactsToPlain[][] = [];
  for (let i = 0; i < todo.length; i += A_RUN) runs.push(todo.slice(i, i + A_RUN));
  const one = async (some: readonly FactsToPlain[]) => {
    const place = some.length === 1 ? some[0]?.name : undefined;
    const said = await inPlainWords(some, async (prompt) => {
      const run = await runCodex(prompt, {
        model: RESEARCH_CODEX_MODEL,
        search: false,
        label: 'facts in plain words',
        listed: false,
        ...(place ? { place } : {}),
      });
      return run.text;
    });
    const more: Kept = {};
    for (const c of some) {
      const lines = said.get(c.slug);
      if (!lines) continue;
      out.set(c.slug, lines);
      more[factsKey(c)] = lines;
    }
    keep(more);
    console.log(`  ${said.size} of ${some.length} answered`);
  };
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let some = runs.shift(); some; some = runs.shift()) {
        try {
          await one(some);
        } catch (err) {
          console.warn(`  not answered: ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  return out;
}
