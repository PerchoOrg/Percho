/**
 * What the page of a city with no film says of the city itself, kept in its
 * row (`page_data.basics`, `lib/cities/basics.ts`; phase1682): its people,
 * rent and prices from the Census Bureau, its drives over OpenStreetMap's
 * roads, and what is next for it — one Codex run that searches, in the words
 * and by the rules a filmed city's is asked (`researchPrompt`).
 *
 *   pnpm --filter @percho/web city:basics <city-slug…> [--dry]
 *   pnpm --filter @percho/web city:basics --missing    # every basic card with none kept
 *
 * A part whose source gives nothing this time leaves what was kept of it. Run
 * it on the Mac, where Codex and the roads are. Service role: this file is in
 * scripts/admin/ and run by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import { askJson } from '../../apps/web/lib/cities/ask';
import { anchorsAway, censusBlocks, locationNote } from '../../apps/web/lib/cities/auto-profile';
import { type CityBasics, cityBasicsSchema } from '../../apps/web/lib/cities/basics';
import { fetchCityCensus } from '../../apps/web/lib/cities/census';
import { ANCHORS, cityDrives } from '../../apps/web/lib/cities/city-drives';
import { researchPrompt } from '../../apps/web/lib/poi/tour-steps/city-profile';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const missing = argv.includes('--missing');
const slugs = argv.filter((a) => !a.startsWith('--'));
/** Cities at once: each is one search. */
const AT_ONCE = 4;
const STATE_NAMES: Record<string, string> = { GA: 'Georgia', WA: 'Washington' };

interface City {
  id: string;
  slug: string;
  name: string;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  page_data: Record<string, unknown> | null;
}

/** What is being planned or built, each item with the page it was read on. */
async function askPlans(city: City): Promise<CityBasics['planning']> {
  const state = STATE_NAMES[city.state] ?? city.state;
  const answer = await askJson(
    researchPrompt(city.name, state, new Date().getUTCFullYear(), ['planning']),
    { label: 'city basics: planning', place: city.name, grounded: true },
  );
  if (!answer.ok) throw new Error(answer.error);
  const found = (answer.value as { planning?: unknown }).planning;
  return (Array.isArray(found) ? found : []).flatMap((item) => {
    // One item too long is that item left out, not the answer.
    const one = cityBasicsSchema.shape.planning.safeParse([item]);
    return one.success && (item as { url?: string }).url ? (one.data ?? []) : [];
  });
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0 && !missing)
    throw new Error('Usage: pnpm city:basics <city-slug…> | --missing [--dry]');
  const sb = createClient(url, key);

  const wanted = missing
    ? await sb
        .from('basic_card_places')
        .select('slug')
        .eq('level', 'city')
        .then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return (data ?? []).map((c) => c.slug as string);
        })
    : slugs;
  const { data, error } = await sb
    .from('cities')
    .select('id, slug, name, state, county, lat, lng, page_data')
    .in('slug', wanted)
    .order('slug');
  if (error) throw new Error(error.message);
  const cities = ((data ?? []) as City[]).filter((c) => !missing || !c.page_data?.basics);
  for (const slug of slugs) {
    if (!cities.some((c) => c.slug === slug)) throw new Error(`${slug}: no such city`);
  }

  const queue = [...cities];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let city = queue.shift(); city; city = queue.shift()) {
        const said: string[] = [];
        const or = async <T>(what: string, of: Promise<T>): Promise<T | null> =>
          of.catch((err) => {
            said.push(`${what}: ${err instanceof Error ? err.message : err}`);
            return null;
          });
        const at =
          city.lat !== null && city.lng !== null
            ? { state: city.state, lat: city.lat, lng: city.lng }
            : null;
        const [census, drives, planning] = await Promise.all([
          or('census', fetchCityCensus(city.name, city.state)),
          at ? or('drives', cityDrives(at)) : null,
          or("what's next", askPlans(city)),
        ]);
        const blocks = census ? censusBlocks(census) : null;
        const [anchor] = at ? anchorsAway(at, (ANCHORS[city.state] ?? []).slice(0, 1)) : [];
        const gettingAround = [
          ...(drives ?? []),
          ...(census
            ? [
                {
                  label: 'Average trip to work',
                  value: `${Math.round(census.city.commuteMin)} min · ${census.acs}`,
                },
              ]
            : []),
        ];
        const before = cityBasicsSchema.safeParse(city.page_data?.basics);
        const basics = cityBasicsSchema.parse({
          ...(before.success ? before.data : {}),
          ...(at && anchor
            ? {
                locationNote: locationNote(at, {
                  ...anchor,
                  name: anchor.name.replace(/^Downtown/, 'downtown'),
                }),
              }
            : {}),
          ...(blocks
            ? {
                stats: blocks.stats,
                compare: blocks.compare,
                growth: blocks.growth,
                sources: blocks.sources,
              }
            : {}),
          ...(gettingAround.length > 0 ? { gettingAround } : {}),
          ...(planning && planning.length > 0 ? { planning } : {}),
        });
        console.log(
          [
            `${city.slug} — ${basics.locationNote ?? ''}`,
            `  ${(basics.stats ?? []).map((s) => `${s.label} ${s.value}`).join(' · ') || 'no census figures'}`,
            `  ${(basics.gettingAround ?? []).map((g) => `${g.label} ${g.value}`).join(' · ')}`,
            ...(basics.planning ?? []).map((p) => `  next: ${p.title} — ${p.text}`),
            ...said.map((s) => `  MISSING ${s}`),
          ].join('\n'),
        );
        if (dry) continue;
        // Read again: another job may have written its own part meanwhile.
        const { data: now, error: reread } = await sb
          .from('cities')
          .select('page_data')
          .eq('id', city.id)
          .single();
        if (reread) throw new Error(`${city.slug}: ${reread.message}`);
        const { error: failed } = await sb
          .from('cities')
          .update({ page_data: { ...((now.page_data ?? {}) as object), basics } })
          .eq('id', city.id);
        if (failed) throw new Error(`${city.slug}: ${failed.message}`);
      }
    }),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
