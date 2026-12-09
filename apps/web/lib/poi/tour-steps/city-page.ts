/**
 * `page` step — the rest of a city's page, by the pipeline (phase863). City
 * films only; the last step of `--steps film`.
 *
 * A city's film is one part of its page. The rest — every scored school in
 * and around it, its natural-hazard ratings, the everyday places around its
 * centre, and the places listed after the film with a sentence each — was
 * made by three scripts somebody had to remember, two of which wrote files a
 * commit had to carry. Roswell went on show without any of it (owner
 * 2026-12-09: 「要补 然后做成规则」). This step runs them for one city, writing
 * onto its row (`cities.page_data`) and its places, so nothing waits on a
 * commit:
 *
 *   city:schools --city <slug>              the Schools sheet
 *   community:safety --cities --city <slug> hazards and everyday places
 *   city:around <slug>                      the page after the film
 *
 * Runs on the Mac, from `apps/web`, as a person would type them.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { type RunRow, type TourDb, saveStep } from './shared';

const WEB = resolve(__dirname, '../../..');

const COMMANDS = (slug: string) => [
  { what: 'schools', args: ['city:schools', '--city', slug] },
  { what: 'hazards and everyday places', args: ['community:safety', '--cities', '--city', slug] },
  { what: 'places after the film', args: ['city:around', slug] },
];

/** The last line a command printed that says something. PURE. */
export function lastSaid(out: string): string {
  return (
    out
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('>'))
      .at(-1) ?? ''
  ).slice(0, 200);
}

export async function runCityPage(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A city's page is a city film's step." };
  }
  const { data: city } = await sb
    .from('cities')
    .select('slug')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!city) return { error: 'not_found', message: 'No such city.' };
  const parts: Array<{ what: string; ok: boolean; said: string }> = [];
  for (const c of COMMANDS(city.slug)) {
    const out = spawnSync('pnpm', ['--silent', ...c.args], {
      cwd: WEB,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: 15 * 60_000,
      env: process.env,
    });
    parts.push({
      what: c.what,
      ok: out.status === 0,
      said: lastSaid(`${out.stdout ?? ''}${out.stderr ?? ''}`),
    });
  }
  const failed = parts.filter((p) => !p.ok);
  const result = failed.length
    ? {
        error: 'page_incomplete',
        message: failed.map((p) => `${p.what}: ${p.said}`).join('; '),
        parts,
      }
    : { parts };
  await saveStep(sb, run, 'page', result);
  return failed.length ? result : { ok: true, parts };
}
