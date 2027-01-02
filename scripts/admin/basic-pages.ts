/**
 * Keeps the page of every city and metro area with no film whole (phase1690):
 * finds what each one owes, runs the steps that make it, then reads the page a
 * buyer gets and writes down what it still has nothing for. The steps, their
 * order and the record are `apps/web/lib/basic-cards/page-parts.ts`.
 *
 *   pnpm --filter @percho/web card:pages                        # every city, then every metro area
 *   pnpm --filter @percho/web card:pages --level city conley-ga rex-ga
 *   pnpm --filter @percho/web card:pages --level area --step parts   # one step alone
 *   … --again       # with --step or slugs: runs it where it was done before too
 *   … --report      # runs nothing: what is owed and what is blank
 *
 * A step that fails stops that place there: it is named at the end, the run
 * ends as failed, and the next run starts at that step. `com.percho.basic-pages`
 * runs it every six hours on the Mac, so a place that becomes a basic card has
 * its page without anyone asking. Each step is a program of its own, and its
 * words are kept in `~/Library/Logs/percho-basic-pages/`.
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3), on the Mac, where
 * Codex and the roads are.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  COME_BACK,
  PAGE_LEVELS,
  PAGE_STEPS,
  type PageLevel,
  type PageRecord,
  type PageStep,
  areaBlanks,
  cityBlanks,
  owedSteps,
  pageRecord,
} from '../../apps/web/lib/basic-cards/page-parts.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';

const ARGS = process.argv.slice(2);
const value = (flag: string) => {
  const i = ARGS.indexOf(flag);
  return i < 0 ? undefined : ARGS[i + 1];
};
const AGAIN = ARGS.includes('--again');
const REPORT = ARGS.includes('--report');
const STEP = value('--step');
const LEVELS = PAGE_LEVELS.filter((l) => !value('--level') || l === value('--level'));
const SLUGS = ARGS.filter(
  (a, i) => !a.startsWith('--') && !/^--(level|step)$/.test(ARGS[i - 1] ?? ''),
);
/** Places at once: each Codex step is one search, and the films' own asks run beside them. */
const AT_ONCE = 4;
/** The week's share past which nothing more is asked of the plan, as in `wider-facts-ask.ts`. */
const WEEK_NEARLY_SPENT = 90;
const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '../../apps/web');
const LOGS = join(homedir(), 'Library/Logs/percho-basic-pages');
const TABLE = { city: 'cities', area: 'metro_areas' } as const;

// A workspace worktree has no .env.local of its own: the reference worktree's is read.
for (const file of [
  join(HERE, '../../.env.local'),
  join(homedir(), 'Workspace', 'Percho', '.env.local'),
]) {
  if (!existsSync(file)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, kept] = m;
    if (name && kept !== undefined && !process.env[name])
      process.env[name] = kept.trim().replace(/^["']|["']$/g, '');
  }
}

interface Place {
  id: string;
  slug: string;
  page_data: Record<string, unknown> | null;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(url, key, { auth: { persistSession: false } });
const today = () => new Date().toISOString().slice(0, 10);
const say = (line: string) =>
  console.log(`${new Date().toISOString().slice(0, 16).replace('T', ' ')} ${line}`);

/** The basic cards of a level, the most sold first. */
async function placesOf(level: PageLevel): Promise<Place[]> {
  const { data: cards, error } = await sb
    .from('basic_card_places')
    .select('slug, size')
    .eq('level', level);
  if (error) throw new Error(error.message);
  const size = new Map((cards ?? []).map((c) => [c.slug as string, Number(c.size ?? 0)]));
  for (const slug of SLUGS)
    if (!size.has(slug)) throw new Error(`${slug}: no basic card of a ${level}`);
  const { data, error: unread } = await sb
    .from(TABLE[level])
    .select('id, slug, page_data')
    .in('slug', SLUGS.length > 0 ? SLUGS : [...size.keys()]);
  if (unread) throw new Error(unread.message);
  return ((data ?? []) as Place[]).sort(
    (a, b) => (size.get(b.slug) ?? 0) - (size.get(a.slug) ?? 0) || a.slug.localeCompare(b.slug),
  );
}

/** Puts one more thing in a place's record, over what the row says now: the steps write there too. */
async function note(level: PageLevel, place: Place, of: (kept: PageRecord) => PageRecord) {
  const { data, error } = await sb
    .from(TABLE[level])
    .select('page_data')
    .eq('id', place.id)
    .single();
  if (error) throw new Error(`${place.slug}: ${error.message}`);
  const now = (data.page_data ?? {}) as Record<string, unknown>;
  place.page_data = { ...now, page: of(pageRecord(now)) };
  const { error: failed } = await sb
    .from(TABLE[level])
    .update({ page_data: place.page_data })
    .eq('id', place.id);
  if (failed) throw new Error(`${place.slug}: ${failed.message}`);
}

/** One step for these places, as a program of its own. Its exit code, and the last it said. */
function run(step: PageStep, slugs: readonly string[]): Promise<{ code: number; last: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      join(WEB, 'node_modules/.bin/tsx'),
      [join(HERE, step.script), ...step.args(slugs)],
      { cwd: WEB, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    const keep = (chunk: Buffer) => {
      out += chunk;
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('close', (code) => {
      const name = slugs.length > 1 ? `${slugs[0]}-and-${slugs.length - 1}` : slugs[0];
      writeFileSync(join(LOGS, `${name}.${step.name}.log`), out);
      resolve({ code: code ?? 1, last: out.trim().split('\n').slice(-3).join(' | ') });
    });
  });
}

/** Whether the plan has room for more questions. */
async function codexHasRoom(): Promise<boolean> {
  const { primary, secondary, allowed } = await readCodexLimits();
  const used = Math.max(primary?.usedPercent ?? 0, secondary?.usedPercent ?? 0);
  return allowed !== false && used < WEEK_NEARLY_SPENT;
}

/** The page a buyer gets, read for what it has nothing for. */
async function blanksOf(level: PageLevel, slug: string): Promise<string[]> {
  if (level === 'city') {
    const { fetchCityDetail } = await import('../../apps/web/lib/cities/detail.js');
    const page = await fetchCityDetail(slug, { basic: true });
    if (!page) throw new Error(`${slug}: its page does not open`);
    return cityBlanks(page);
  }
  const { fetchAreaDetail } = await import('../../apps/web/lib/cities/area-detail.js');
  const page = await fetchAreaDetail(slug, { basic: true });
  if (!page) throw new Error(`${slug}: its page does not open`);
  return areaBlanks(page);
}

/** What stands at a level: who owes what, and what the finished pages have nothing for. */
function report(level: PageLevel, places: readonly Place[]) {
  const owed = new Map<string, number>();
  const blank = new Map<string, string[]>();
  let whole = 0;
  for (const place of places) {
    const steps = owedSteps(level, place.page_data, today());
    if (steps.length === 0) whole++;
    for (const { name } of steps) owed.set(name, (owed.get(name) ?? 0) + 1);
    for (const name of pageRecord(place.page_data).blank ?? [])
      blank.set(name, [...(blank.get(name) ?? []), place.slug]);
  }
  say(`${level}: ${places.length} basic cards, ${whole} owe nothing`);
  for (const [name, n] of owed) console.log(`  owed   ${name}: ${n}`);
  for (const [name, slugs] of [...blank].sort(([, a], [, b]) => b.length - a.length))
    console.log(
      `  blank  ${name}: ${slugs.length}${slugs.length <= 12 ? ` (${slugs.join(', ')})` : ''}`,
    );
}

async function level(of: PageLevel): Promise<string[]> {
  const places = await placesOf(of);
  const failed = new Map<string, string>();
  const touched = new Set<Place>();
  const steps = REPORT ? [] : PAGE_STEPS[of].filter((s) => !STEP || s.name === STEP);
  if (STEP && !PAGE_STEPS[of].some((s) => s.name === STEP))
    throw new Error(`${STEP}: no such step of a ${of}`);
  for (const step of steps) {
    const queue = places.filter(
      (p) =>
        !failed.has(p.slug) &&
        (AGAIN || owedSteps(of, p.page_data, today()).some((s) => s.name === step.name)),
    );
    if (queue.length === 0) continue;
    if (step.codex && !(await codexHasRoom())) {
      say(`${of} ${step.name}: ${queue.length} wait for the Codex plan's next week`);
      continue;
    }
    say(`${of} ${step.name}: ${queue.length} to do`);
    let done = 0;
    let later = false;
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        while (!later && queue.length > 0) {
          const these = queue.splice(0, step.takes);
          const slugs = these.map((p) => p.slug);
          const { code, last } = await run(step, slugs);
          if (code === COME_BACK) {
            later = true;
            queue.unshift(...these);
          } else if (code === 0) {
            for (const place of these) {
              await note(of, place, (kept) => ({
                ...kept,
                steps: { ...kept.steps, [step.name]: today() },
              }));
              touched.add(place);
              done++;
            }
          } else {
            say(`  FAILED ${step.name} ${slugs.join(' ')} — ${last}`);
            for (const slug of slugs) failed.set(slug, step.name);
          }
        }
      }),
    );
    say(
      `${of} ${step.name}: ${done} done${later ? `, ${queue.length} another day: its source is done for today` : ''}`,
    );
  }
  for (const place of touched) {
    try {
      const blank = await blanksOf(of, place.slug);
      await note(of, place, (kept) => ({ ...kept, blank, read: today() }));
    } catch (err) {
      failed.set(place.slug, 'read');
      say(`  FAILED read ${place.slug} — ${err instanceof Error ? err.message : err}`);
    }
  }
  report(of, places);
  return [...failed].map(([slug, step]) => `${slug} at ${step}`);
}

async function main() {
  if (LEVELS.length === 0) throw new Error(`--level is one of ${PAGE_LEVELS.join(', ')}`);
  if (SLUGS.length > 0 && LEVELS.length > 1) throw new Error('slugs need --level city or area');
  if (AGAIN && !STEP && SLUGS.length === 0)
    throw new Error('--again makes pages made already: name the step or the places');
  mkdirSync(LOGS, { recursive: true });
  const failed: string[] = [];
  for (const of of LEVELS) failed.push(...(await level(of)));
  if (failed.length > 0) throw new Error(`${failed.length} not finished: ${failed.join(', ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
