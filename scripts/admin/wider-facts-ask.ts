/**
 * Asks for the facts of cities and metro areas alone and puts them in plain
 * words (phase1307). The pipeline asks as a film is made (the `facts` step,
 * `tour-steps/facts.ts`); this is for a place that has its film, and for a
 * first look at what an ask brings back.
 *
 *   pnpm --filter @percho/web facts:ask --city dawsonville-ga marietta-ga --area greater-atlanta-ga
 *   … --dry              # asks and words, prints, keeps nothing
 *   … --out facts.json   # what came back, as a file
 *   … --again            # asks even where the place was asked before
 *   … --no-translate     # leaves the new lines in English for a later `app:translate`
 *
 * Kept in `city_facts` / `metro_area_facts`, where /review shows them. A
 * city's page and an area's print their own, so the new lines are put in the
 * app's other four languages as the run ends (`--no-translate` leaves that to
 * a later `app:translate`).
 *
 * A community's are `community:facts-ask`. On the Codex plan: one searching
 * run that writes the facts in plain words and one that holds each against
 * its page (a city's first version, phase1384; an area's, phase1399), and a
 * place asked again keeps its newest answer alone. It stops before it starts
 * when the plan's week is nearly spent.
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { askFactsOf, factsAsked, wordRowsOf } from '../../apps/web/lib/communities/facts-ask.js';
import { type AnyFactRow, readFactsOf } from '../../apps/web/lib/communities/facts-store.js';
import {
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
} from '../../apps/web/lib/communities/wider-facts.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';
import { translateLines } from './translate-new.js';

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const AGAIN = ARGS.includes('--again');
const OUT = ARGS.includes('--out') ? ARGS[ARGS.indexOf('--out') + 1] : undefined;
/** The week's share past which nothing more is asked: the films' own asks come first. */
const WEEK_NEARLY_SPENT = 90;

/** `--city a b --area c`: each slug under the flag before it. */
function asked(args: readonly string[]): Array<{ level: 'city' | 'area'; slug: string }> {
  const out: Array<{ level: 'city' | 'area'; slug: string }> = [];
  let level: 'city' | 'area' | null = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (a === '--city' || a === '--area') level = a === '--city' ? 'city' : 'area';
    else if (a === '--out') i += 1;
    else if (!a.startsWith('--') && level) out.push({ level, slug: a });
  }
  return out;
}

// A workspace worktree has no .env.local of its own: the reference worktree's is read.
for (const file of [
  join(process.cwd(), '../../.env.local'),
  join(homedir(), 'Workspace', 'Percho', '.env.local'),
]) {
  if (!existsSync(file)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^["']|["']$/g, '');
    }
  }
}

async function main() {
  const places = asked(ARGS);
  if (places.length === 0) {
    console.error(
      'Usage: facts:ask [--city <slug> …] [--area <slug> …] [--dry] [--again] [--no-translate] [--out <file>]',
    );
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  const limits = await readCodexLimits();
  const week = [limits.primary, limits.secondary]
    .flatMap((w) => (w ? [w] : []))
    .sort((a, b) => (b.windowDurationMins ?? 0) - (a.windowDurationMins ?? 0))[0];
  console.log(
    `Codex plan: ${week ? `${week.usedPercent}% of its longest window used` : 'no window read'}`,
  );
  if (limits.allowed === false || (week && week.usedPercent >= WEEK_NEARLY_SPENT))
    throw new Error(`the Codex plan is at ${week?.usedPercent ?? '?'}%: not asked`);

  const results: unknown[] = [];
  const failed: string[] = [];
  /** The cities whose page has new lines. */
  const written = { city: [] as string[], area: [] as string[] };
  for (const { level, slug } of places) {
    try {
      const of = await placeOfSlug(sb, level, slug);
      // An answer with nothing in it is a search that failed, not a place with no facts: two cities
      // stood without any for three days, and gave 12 and 11 when asked again (2027-01-02).
      let rows: AnyFactRow[] =
        DRY || AGAIN || !(await factsAsked(sb, level, of.place.id))
          ? []
          : await readFactsOf(sb, level, of.place.id);
      const before = rows.length > 0;
      let askTokens: number | null = 0;
      let seconds = 0;
      let checked = '';
      if (!before) {
        const answer = await askFactsOf(sb, level, of.place, of.prompt, { keep: !DRY });
        askTokens = answer.tokens;
        seconds = answer.seconds;
        if (answer.checked)
          checked = `, check: ${answer.checked.fixed} put right, ${answer.checked.dropped} dropped, ${answer.checked.closed} unread`;
        rows = DRY ? answer.rows : await readFactsOf(sb, level, of.place.id);
      }
      const wordTokens = await wordRowsOf(
        sb,
        level,
        new Map([[of.place.id, rows]]),
        new Map([[of.place.id, of.place.name]]),
        { keep: !DRY },
      );
      // Asked before too: its plain words may be from now, and what is translated is not asked for again.
      if (!DRY) written[level].push(slug);
      // What was just asked: the newest answer's rows, which the wording changed in place.
      const newest = rows
        .filter(
          (r) => r.found_at === rows.reduce((max, x) => (x.found_at > max ? x.found_at : max), ''),
        )
        .sort((a, b) => a.side.localeCompare(b.side) || a.place - b.place);
      console.log(
        `${level} ${slug}: ${before ? 'asked before' : 'asked'}, ${newest.length} facts, ${seconds} s, ${askTokens ?? '?'} + ${wordTokens} tokens${checked}`,
      );
      for (const r of newest)
        console.log(
          `    ${r.side === 'good' ? '+' : '−'} ${r.topic ? `[${r.topic}] ` : ''}${r.plain_line ?? r.line}${r.left_out ? `   [off the page: ${r.left_out}]` : ''}\n        ${r.plain_why ?? r.why}\n        as found: ${r.line} ← ${r.source}`,
        );
      results.push({
        level,
        slug,
        name: of.place.name,
        kept: !DRY,
        seconds,
        tokens: { ask: askTokens, words: wordTokens },
        prompt: of.prompt,
        facts: newest.map((r) => ({
          side: r.side,
          place: r.place,
          line: r.line,
          why: r.why,
          source: r.source,
          plain_side: r.plain_side,
          plain_line: r.plain_line,
          plain_why: r.plain_why,
          left_out: r.left_out,
        })),
      });
    } catch (err) {
      failed.push(`${level} ${slug}`);
      console.warn(`${level} ${slug}: FAILED ${err instanceof Error ? err.message : err}`);
    }
  }
  if (!ARGS.includes('--no-translate')) {
    translateLines(written.city, 'city');
    translateLines(written.area, 'area');
  }
  if (OUT) {
    writeFileSync(OUT, `${JSON.stringify(results, null, 1)}\n`);
    console.log(`written to ${OUT}`);
  }
  if (failed.length > 0) throw new Error(`${failed.length} not asked: ${failed.join(', ')}`);
}

/** The place of a slug at a level, and its ask. */
async function placeOfSlug(
  // biome-ignore lint/suspicious/noExplicitAny: an untyped admin client, as in the other admin scripts
  sb: any,
  level: 'city' | 'area',
  slug: string,
): Promise<{
  place: { id: string; name: string; city?: string | null; state?: string | null };
  prompt: string;
}> {
  if (level === 'city') {
    const { data: c, error } = await sb
      .from('cities')
      .select('id, name, state, county, website, profile')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!c) throw new Error('no such city');
    return {
      // Its state goes with it: the check says "a city in GA".
      place: { id: c.id, name: c.name, state: c.state },
      prompt: buildCityFactsPrompt({
        name: c.name,
        state: c.state,
        county: c.county,
        website: c.website,
        printed: printedOnCityPage(c.profile),
      }),
    };
  }
  const { data: a, error } = await sb
    .from('metro_areas')
    .select('id, name, state, states, core_city, census_name, counties, website')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!a) throw new Error('no such metro area');
  return {
    // Its core city goes with it: the check says "the metro area around Atlanta, GA".
    place: { id: a.id, name: a.name, city: a.core_city, state: a.state },
    prompt: buildAreaFactsPrompt({
      name: a.name,
      coreCity: a.core_city,
      state: a.state,
      censusName: a.census_name,
      states: a.states ?? [],
      counties: (a.counties ?? []).length,
      website: a.website,
    }),
  };
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
