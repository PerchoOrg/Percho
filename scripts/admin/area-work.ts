/**
 * Keeps a metro area's Work figures in its row (`page_data.work`), for the
 * Work section of its page (phase1551): payroll jobs, their fields and the
 * unemployment rate from the Bureau of Labor Statistics; where the jobs are,
 * copied out of the area's own Facts by one Codex run with nothing searched
 * (`lib/cities/work.ts`).
 *
 *   pnpm --filter @percho/web area:work <area-slug…> [--dry]
 *
 * The Bureau's keyless door answers 25 calls a day, two areas a call. Once the
 * day is spent the run ends with code 75, and the rest are another day's. Free.
 */
import { createClient } from '@supabase/supabase-js';
import { COME_BACK } from '../../apps/web/lib/basic-cards/page-parts';
import {
  AREAS_A_CALL,
  JobsAnotherDay,
  areaWorkSchema,
  askWorkFigures,
  fetchAreaJobs,
} from '../../apps/web/lib/cities/work';
import { newestAnswer, readFactsOf } from '../../apps/web/lib/communities/facts-store';
import { stamp } from '../../apps/web/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex';
import type { AreaWork } from '../../packages/shared/src/area';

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

  for (let i = 0; i < slugs.length; i += AREAS_A_CALL) {
    const these = slugs.slice(i, i + AREAS_A_CALL);
    const { data, error } = await sb
      .from('metro_areas')
      .select('id, slug, name, state, cbsa_code, page_data')
      .in('slug', these);
    if (error) throw new Error(error.message);
    const areas = these.map((slug) => {
      const area = data?.find((a) => a.slug === slug);
      if (!area) throw new Error(`${slug}: no such area`);
      return area;
    });
    const jobs = await fetchAreaJobs(areas);
    for (const [n, area] of areas.entries()) await keep(area, jobs[n] ?? null);
  }

  async function keep(
    area: {
      id: string;
      slug: string;
      name: string;
      state: string;
      cbsa_code: string | null;
      page_data: unknown;
    },
    jobs: Omit<AreaWork, 'centres'> | null,
  ) {
    const { slug } = area;
    if (!jobs) {
      console.log(
        `${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'}): the Bureau counts no jobs there, what is kept stays`,
      );
      return;
    }
    const before = areaWorkSchema.safeParse((area.page_data as { work?: unknown } | null)?.work);
    const facts = newestAnswer(await readFactsOf(sb, 'area', area.id)).flatMap((r) =>
      r.left_out === null && !r.dropped_at && r.plain_line && r.plain_why
        ? [{ line: r.plain_line, why: r.plain_why }]
        : [],
    );
    const told = await askWorkFigures({ name: area.name, state: area.state, level: 'area' }, facts);
    const centres = told.centres ?? (before.success ? before.data.centres : undefined);
    const work = { ...jobs, ...(centres ? { centres } : {}) };
    console.log(
      [
        `${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'}, ${facts.length} facts read)`,
        `  ${work.jobs.toLocaleString('en-US')} jobs · ${work.change ?? '?'}% in a year · ${work.unemployment ?? '?'}% unemployed · ${work.month}`,
        ...work.fields.map((f) => `    ${f.name.padEnd(30)} ${f.jobs.toLocaleString('en-US')}`),
        `  centres: ${work.centres?.join(' · ') ?? 'nothing'}`,
      ].join('\n'),
    );
    if (dry) {
      console.log('  --dry: nothing written');
      return;
    }
    // Read again: another job may have written its own part meanwhile.
    const { data: now, error: reread } = await sb
      .from('metro_areas')
      .select('page_data')
      .eq('id', area.id)
      .single();
    if (reread) throw new Error(`${slug}: ${reread.message}`);
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...((now.page_data ?? {}) as object), work } })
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
  process.exit(err instanceof JobsAnotherDay ? COME_BACK : 1);
});
