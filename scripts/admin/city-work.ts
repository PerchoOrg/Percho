/**
 * Keeps a city's Work figures in its row (`page_data.work`), for the Work
 * section of its page (phase1551): what its residents do, from the Census
 * Bureau's survey; its largest employers and its count of jobs, copied out of
 * its own Facts by one Codex run with nothing searched (`lib/cities/work.ts`).
 *
 *   pnpm --filter @percho/web city:work <city-slug…> [--dry]
 *   pnpm --filter @percho/web city:work --all [--missing] [--dry]
 *
 * `--missing` leaves alone a city that has figures kept. A source that gives
 * nothing this time leaves what was kept from it. Free: the survey is public
 * and the run is on the Codex plan. Run it on the Mac, where Codex is.
 */
import { createClient } from '@supabase/supabase-js';
import { askWorkFigures, cityWorkSchema, fetchResidentsWork } from '../../apps/web/lib/cities/work';
import {
  type AnyFactRow,
  newestAnswer,
  readFactsOf,
} from '../../apps/web/lib/communities/facts-store';
import { stamp } from '../../apps/web/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const all = argv.includes('--all');
const missing = argv.includes('--missing');
const slugs = argv.filter((a) => !a.startsWith('--'));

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
  const read = sb.from('cities').select('id, slug, name, state, page_data').eq('status', 'active');
  const { data: cities, error } = await (all ? read : read.in('slug', slugs)).order('slug');
  if (error) throw new Error(error.message);
  for (const slug of slugs) {
    if (!cities?.some((c) => c.slug === slug)) throw new Error(`${slug}: no such city on show`);
  }

  for (const city of cities ?? []) {
    const pageData = (city.page_data ?? {}) as Record<string, unknown>;
    const before = cityWorkSchema.safeParse(pageData.work);
    const kept = before.success ? before.data : {};
    if (missing && (kept.residents || kept.employers || kept.jobs)) continue;

    const residents = await fetchResidentsWork(city.name, city.state).catch((err) => {
      console.log(`${city.slug}: census — ${err instanceof Error ? err.message : err}`);
      return null;
    });
    const facts = printed(await readFactsOf(sb, 'city', city.id));
    const told = await askWorkFigures({ name: city.name, state: city.state, level: 'city' }, facts);
    const work = {
      ...kept,
      ...(residents ? { residents } : {}),
      ...(told.jobs ? { jobs: told.jobs } : {}),
      ...(told.employers ? { employers: told.employers } : {}),
    };
    console.log(`${city.slug} — ${city.name}, ${city.state} (${facts.length} facts read)`);
    if (work.residents) {
      const r = work.residents;
      console.log(
        `  residents: ${r.fields.map((f) => `${f.name} ${f.pct}%`).join(' · ')} · at home ${r.home}% (${r.against} ${r.stateHome}%)`,
      );
    } else console.log('  residents: nothing');
    console.log(
      `  jobs: ${work.jobs ? `${work.jobs.count} (${work.jobs.year ?? 'no year'})` : 'nothing'}`,
    );
    console.log(
      `  employers: ${work.employers ? `${work.employers.rows.map((e) => `${e.name} ${e.people}`).join(' · ')} (${work.employers.year ?? 'no year'})` : 'nothing'}`,
    );
    if (!work.residents && !work.jobs && !work.employers) continue;
    if (dry) {
      console.log('  --dry: nothing written');
      continue;
    }
    const { error: failed } = await sb
      .from('cities')
      .update({ page_data: { ...pageData, work } })
      .eq('id', city.id);
    if (failed) throw new Error(`${city.slug}: ${failed.message}`);
    // Only where the run was made: a place with no facts was asked nothing.
    if (facts.length > 0) {
      await stamp(sb, { level: 'city', placeId: city.id, model: RESEARCH_CODEX_MODEL }, [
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
