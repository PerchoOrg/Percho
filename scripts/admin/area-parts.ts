/**
 * "Where to live" for a metro area with no film (phase1682): the parts locals
 * divide it into, kept at `page_data.parts` and drawn by its page. One Codex
 * run an area, which searches (`areaPartsPrompt`). An area with a film has the
 * parts its film was written from.
 *
 *   pnpm --filter @percho/web area:parts <area-slug…> [--dry]
 *   pnpm --filter @percho/web area:parts --missing [--dry]    # every basic card with none kept
 *
 * Run it on the Mac, where Codex is. Service role: this file is in
 * scripts/admin/ and run by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import { areaPartsPrompt, parseAreaResearch } from '../../apps/web/lib/cities/area-research';
import { askJson } from '../../apps/web/lib/cities/ask';
import { stamp } from '../../apps/web/lib/content/stamps';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const missing = argv.includes('--missing');
const slugs = argv.filter((a) => !a.startsWith('--'));
/** Areas at once: each is one search. */
const AT_ONCE = 4;
/** Fewer parts than this is no division of an area. */
const PARTS_LEAST = 3;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0 && !missing)
    throw new Error('Usage: pnpm area:parts <area-slug…> | --missing [--dry]');
  const sb = createClient(url, key);

  const { data: basics, error: unread } = await sb
    .from('basic_card_places')
    .select('slug')
    .eq('level', 'area');
  if (unread) throw new Error(unread.message);
  const basic = new Set((basics ?? []).map((a) => a.slug as string));
  for (const slug of slugs) {
    if (!basic.has(slug)) throw new Error(`${slug}: no basic card of a metro area`);
  }
  const { data, error } = await sb
    .from('metro_areas')
    .select('id, slug, name, state, census_name, page_data')
    .in('slug', missing ? [...basic] : slugs)
    .order('slug');
  if (error) throw new Error(error.message);
  const areas = (data ?? []).filter(
    (a) => !missing || !(a.page_data as { parts?: unknown } | null)?.parts,
  );

  const queue = [...areas];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let area = queue.shift(); area; area = queue.shift()) {
        const answer = await askJson(
          areaPartsPrompt({ name: area.name, state: area.state, censusName: area.census_name }),
          { label: 'where to live', place: area.name, grounded: true },
        );
        const parts = answer.ok
          ? parseAreaResearch(answer.value).parts.filter((p) => p.known_for && p.cities.length > 0)
          : [];
        console.log(
          [
            `${area.slug} — ${area.name}`,
            ...parts.map((p) => `  ${p.name}: ${p.cities.join(', ')}\n    ${p.known_for}`),
            ...(answer.ok ? [] : [`  MISSING: ${answer.error}`]),
          ].join('\n'),
        );
        if (parts.length < PARTS_LEAST) {
          process.exitCode = 1;
          continue;
        }
        if (dry) continue;
        // Read again: another job may have written its own part meanwhile.
        const { data: now, error: reread } = await sb
          .from('metro_areas')
          .select('page_data')
          .eq('id', area.id)
          .single();
        if (reread) throw new Error(`${area.slug}: ${reread.message}`);
        const { error: failed } = await sb
          .from('metro_areas')
          .update({ page_data: { ...((now.page_data ?? {}) as object), parts } })
          .eq('id', area.id);
        if (failed) throw new Error(`${area.slug}: ${failed.message}`);
        await stamp(sb, { level: 'area', placeId: area.id, model: RESEARCH_CODEX_MODEL }, [
          'area.parts',
        ]);
      }
    }),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
