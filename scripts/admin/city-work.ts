/**
 * Keeps a city's Work figures in its row (`page_data.work`), for the Work
 * section of its page (phase1551): what its residents do, from the Census
 * Bureau's survey; its count of jobs, from the Bureau's own count of every
 * city's (phase1686, `data/city-official.json`), and from its Facts where that
 * has none; its largest employers, copied out of its Facts by one Codex run
 * with nothing searched (`lib/cities/work.ts`).
 * Where the Facts name no employer and none is kept, one run looks them up
 * (phase1682).
 *
 *   pnpm --filter @percho/web city:work <city-slug…> [--dry]
 *   pnpm --filter @percho/web city:work --all [--missing] [--dry]   # cities with no film too
 *
 * `--missing` leaves alone a city that has figures kept. A source that gives
 * nothing this time leaves what was kept from it. Free: the survey is public
 * and the run is on the Codex plan. Run it on the Mac, where Codex is.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { askJson } from '../../apps/web/lib/cities/ask';
import { basicZip } from '../../apps/web/lib/cities/basics';
import { censusName } from '../../apps/web/lib/cities/census';
import { type CityOfficial, placeKey } from '../../apps/web/lib/cities/official';
import { STATE_FIPS } from '../../apps/web/lib/cities/state-fips';
import {
  askWorkFigures,
  cityWorkSchema,
  employersIn,
  employersPrompt,
  fetchResidentsWork,
  fetchZipWork,
  largestEmployers,
} from '../../apps/web/lib/cities/work';
import {
  type AnyFactRow,
  newestAnswer,
  readFactsOf,
} from '../../apps/web/lib/communities/facts-store';
import { stamp } from '../../apps/web/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex';

const OFFICIAL = JSON.parse(
  readFileSync(new URL('./data/city-official.json', import.meta.url), 'utf8'),
) as CityOfficial;

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const all = argv.includes('--all');
const missing = argv.includes('--missing');
const slugs = argv.filter((a) => !a.startsWith('--'));
/** The Bureau moves its smallest counts about; "1 jobs" is none worth printing. */
const JOBS_LEAST = 10;
const STATES: Record<string, string> = { GA: 'Georgia', WA: 'Washington' };
/** Cities at once: Census Reporter turns more away. */
const AT_ONCE = 3;

/** The facts a page prints, in its words. */
const printed = (rows: readonly AnyFactRow[]) =>
  newestAnswer(rows).flatMap((r) =>
    r.left_out === null && !r.dropped_at && r.plain_line && r.plain_why
      ? [{ line: r.plain_line, why: r.plain_why }]
      : [],
  );

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0 && !all)
    throw new Error('Usage: pnpm city:work <city-slug…> | --all [--missing] [--dry]');
  const sb = createClient(url, key);
  const read = sb.from('cities').select('id, slug, name, state, county, page_data');
  const { data: cities, error } = await (all ? read : read.in('slug', slugs)).order('slug');
  if (error) throw new Error(error.message);
  for (const slug of slugs) {
    if (!cities?.some((c) => c.slug === slug)) throw new Error(`${slug}: no such city`);
  }

  const one = async (city: NonNullable<typeof cities>[number], say: (line: string) => void) => {
    const pageData = (city.page_data ?? {}) as Record<string, unknown>;
    const before = cityWorkSchema.safeParse(pageData.work);
    const kept = before.success ? before.data : {};
    if (missing && (kept.residents || kept.employers || kept.jobs)) return;

    const census = <T>(of: Promise<T>) =>
      of.catch((err) => {
        say(`  census — ${err instanceof Error ? err.message : err}`);
        process.exitCode = 1;
        return null;
      });
    // A place the Bureau has no figures of has its ZIP's, by the ZIP's name (phase1690).
    const zip = basicZip(pageData)[0];
    const state = {
      fips: STATE_FIPS[city.state ?? ''] ?? '',
      name: STATES[city.state ?? ''] ?? '',
    };
    const residents =
      (await census(fetchResidentsWork(city.name, city.state))) ??
      (zip && state.name ? await census(fetchZipWork(zip, state)) : null);
    const facts = printed(await readFactsOf(sb, 'city', city.id));
    const told = await askWorkFigures({ name: city.name, state: city.state, level: 'city' }, facts);
    const own =
      OFFICIAL.jobs.places[city.state ?? '']?.[placeKey(censusName(city.name, city.state))];
    // A name with no limits and no count of its own: a post office's (Ellenwood).
    const inZip = own === undefined && zip ? OFFICIAL.jobs.zips[zip] : undefined;
    const counted = own ?? inZip;
    const named =
      largestEmployers(told.employers, counted) ?? largestEmployers(kept.employers, counted);
    const found = named
      ? null
      : await askJson(employersPrompt({ ...city, jobs: counted }), {
          label: 'largest employers',
          place: city.name,
          grounded: true,
        });
    if (found && !found.ok) {
      say(`  employers: ${found.error}`);
      process.exitCode = 1;
    }
    const employers =
      named ?? (found?.ok ? largestEmployers(employersIn(found.value), counted) : undefined);
    const jobs =
      counted && counted >= JOBS_LEAST
        ? {
            count: counted,
            year: OFFICIAL.jobs.year,
            source: `U.S. Census Bureau, LEHD${inZip ? ` · ZIP ${zip}` : ''}`,
          }
        : (told.jobs ?? kept.jobs);
    // The count is of the city's limits and the employers of its addresses:
    // Palmetto's post office has 2,100 people, and the city 1,340 jobs.
    const wider = (employers?.rows ?? []).reduce((n, r) => n + r.people, 0);
    const work = {
      ...((residents ?? kept.residents) ? { residents: residents ?? kept.residents } : {}),
      ...(jobs && jobs.count >= wider ? { jobs } : {}),
      ...(employers ? { employers } : {}),
    };
    say(`${city.slug} — ${city.name}, ${city.state} (${facts.length} facts read)`);
    if (work.residents) {
      const r = work.residents;
      say(
        `  residents: ${r.fields.map((f) => `${f.name} ${f.pct}%`).join(' · ')} · at home ${r.home}% (${r.against} ${r.stateHome}%)`,
      );
    } else say('  residents: nothing');
    say(`  jobs: ${work.jobs ? `${work.jobs.count} (${work.jobs.year ?? 'no year'})` : 'nothing'}`);
    say(
      `  employers: ${work.employers ? `${work.employers.rows.map((e) => `${e.name} ${e.people}`).join(' · ')} (${work.employers.year ?? 'no year'})` : 'nothing'}`,
    );
    if (!work.residents && !work.jobs && !work.employers) return;
    if (dry) {
      say('  --dry: nothing written');
      return;
    }
    // Read again: another job may have written its own part meanwhile.
    const { data: now, error: reread } = await sb
      .from('cities')
      .select('page_data')
      .eq('id', city.id)
      .single();
    if (reread) throw new Error(`${city.slug}: ${reread.message}`);
    const { error: failed } = await sb
      .from('cities')
      .update({ page_data: { ...((now.page_data ?? {}) as object), work } })
      .eq('id', city.id);
    if (failed) throw new Error(`${city.slug}: ${failed.message}`);
    // Only where the run was made: a place with no facts was asked nothing.
    const asked = [
      ...(facts.length > 0 ? (['work.figures'] as const) : []),
      ...(found?.ok ? (['work.employers'] as const) : []),
    ];
    if (asked.length > 0)
      await stamp(sb, { level: 'city', placeId: city.id, model: RESEARCH_CODEX_MODEL }, asked);
    say('  kept in page_data.work');
  };

  const queue = [...(cities ?? [])];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let city = queue.shift(); city; city = queue.shift()) {
        const lines: string[] = [];
        await one(city, (line) => lines.push(line)).finally(() => {
          if (lines.length > 0) console.log(lines.join('\n'));
        });
      }
    }),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
