/**
 * Keeps a metro area's Work figures in its row (`page_data.work`), for the
 * Work section of its page (phase1551): payroll jobs, their fields and the
 * unemployment rate from the Bureau of Labor Statistics; where the jobs are,
 * copied out of the area's own Facts by one Codex run with nothing searched
 * (`lib/cities/work.ts`).
 *
 *   pnpm --filter @percho/web area:work <area-slug…> [--dry]
 *
 * The Bureau's keyless door answers 25 calls a day; an area is one. Free.
 */
import { createClient } from '@supabase/supabase-js';
import { areaWorkSchema, askWorkFigures, fetchAreaJobs } from '../../apps/web/lib/cities/work';
import { newestAnswer, readFactsOf } from '../../apps/web/lib/communities/facts-store';
import { stamp } from '../../apps/web/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const slugs = argv.filter((a) => !a.startsWith('--'));

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0) throw new Error('Usage: pnpm area:work <area-slug…> [--dry]');
  const sb = createClient(url, key);

  for (const slug of slugs) {
    const { data: area, error } = await sb
      .from('metro_areas')
      .select('id, name, state, cbsa_code, page_data')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(`${slug}: ${error.message}`);
    if (!area) throw new Error(`${slug}: no such area`);
    const pageData = (area.page_data ?? {}) as Record<string, unknown>;
    const before = areaWorkSchema.safeParse(pageData.work);

    const jobs = await fetchAreaJobs(area);
    const facts = newestAnswer(await readFactsOf(sb, 'area', area.id)).flatMap((r) =>
      r.left_out === null && !r.dropped_at && r.plain_line && r.plain_why
        ? [{ line: r.plain_line, why: r.plain_why }]
        : [],
    );
    const told = await askWorkFigures({ name: area.name, state: area.state, level: 'area' }, facts);
    const centres = told.centres ?? (before.success ? before.data.centres : undefined);
    console.log(
      `${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'}, ${facts.length} facts read)`,
    );
    if (!jobs) {
      console.log('  the Bureau gave nothing: what is kept stays');
      process.exitCode = 1;
      continue;
    }
    const work = { ...jobs, ...(centres ? { centres } : {}) };
    console.log(
      `  ${work.jobs.toLocaleString('en-US')} jobs · ${work.change ?? '?'}% in a year · ${work.unemployment ?? '?'}% unemployed · ${work.month}`,
    );
    for (const f of work.fields)
      console.log(`    ${f.name.padEnd(30)} ${f.jobs.toLocaleString('en-US')}`);
    console.log(`  centres: ${work.centres?.join(' · ') ?? 'nothing'}`);
    if (dry) {
      console.log('  --dry: nothing written');
      continue;
    }
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...pageData, work } })
      .eq('id', area.id);
    if (failed) throw new Error(`${slug}: ${failed.message}`);
    // Only where the run was made: a place with no facts was asked nothing.
    if (facts.length > 0) {
      await stamp(sb, { level: 'area', placeId: area.id, model: RESEARCH_CODEX_MODEL }, [
        'work.figures',
      ]);
    }
    console.log('  kept in page_data.work');
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
