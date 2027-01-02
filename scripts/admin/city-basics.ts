/**
 * What the page of a city with no film says of the city itself, kept in its
 * row (`page_data.basics`, `lib/cities/basics.ts`; phase1682): its people,
 * rent and prices from the Census Bureau, who finishes its high schools from
 * Georgia's own file (phase1686), its drives over OpenStreetMap's roads, and
 * what is next for it — one Codex run that searches, in the words and by the
 * rules a filmed city's is asked (`researchPrompt`).
 *
 * Which police force serves it goes beside it (`page_data.police`, as a
 * community's has it): a city with none of its own shows its county's; and the
 * ZIP most of its communities are in (`page_data.zip`), for the few cities
 * Zillow has no line for.
 *
 *   pnpm --filter @percho/web city:basics <city-slug…> [--dry]
 *   pnpm --filter @percho/web city:basics --missing    # every basic card with none kept
 *   pnpm --filter @percho/web city:basics <city-slug…> --figures    # all but the search
 *
 * A part whose source gives nothing this time leaves what was kept of it. Run
 * it on the Mac, where Codex and the roads are. Service role: this file is in
 * scripts/admin/ and run by hand (CLAUDE.md §3).
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { askJson } from '../../apps/web/lib/cities/ask';
import { anchorsAway, censusBlocks, locationNote } from '../../apps/web/lib/cities/auto-profile';
import { type CityBasics, cityBasicsSchema } from '../../apps/web/lib/cities/basics';
import { fetchCityCensus } from '../../apps/web/lib/cities/census';
import { ANCHORS, cityConnections, cityDrives } from '../../apps/web/lib/cities/city-drives';
import {
  type CityOfficial,
  graduationOf,
  placeKey,
  yearlyPeople,
} from '../../apps/web/lib/cities/official';
import { isOfCity } from '../../apps/web/lib/cities/own-schools';
import type { OsmRegion } from '../../apps/web/lib/communities/osm-region';
import { forceAt } from '../../apps/web/lib/communities/police';
import type { GeoJsonPolygonLike } from '../../apps/web/lib/geo/point-in-polygon';
import { researchPrompt } from '../../apps/web/lib/poi/tour-steps/city-profile';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const missing = argv.includes('--missing');
const figuresOnly = argv.includes('--figures');
const slugs = argv.filter((a) => !a.startsWith('--'));
/** Cities at once: each is one search. */
const AT_ONCE = 4;
const STATE_NAMES: Record<string, string> = { GA: 'Georgia', WA: 'Washington' };

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`./data/${file}`, import.meta.url), 'utf8')) as T;
const OFFICIAL = data<CityOfficial>('city-official.json');
const REGION = data<OsmRegion>('osm-region.json');
const LISTED = data<{ cities: string[]; counties: string[] }>('police-forces.json');
const FORCES = { cities: new Set(LISTED.cities), counties: new Set(LISTED.counties) };

interface School {
  name: string;
  level: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  /** "GA-656-0182" */
  id: string | null;
}

interface City {
  id: string;
  slug: string;
  name: string;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  boundary: GeoJsonPolygonLike | null;
  page_data: Record<string, unknown> | null;
}

/** Who finishes high school in four years: the city's own schools' beside their district's. */
function graduation(city: City, schools: readonly School[]): CityBasics['education'] {
  const own = schools.filter((s) => isOfCity(s, city));
  const districts = new Map<string, number>();
  for (const s of own) {
    const district = s.id?.split('-').slice(0, 2).join('-');
    if (district && OFFICIAL.graduation.districts[district])
      districts.set(district, (districts.get(district) ?? 0) + 1);
  }
  return (
    graduationOf(
      OFFICIAL.graduation,
      city.state,
      own.flatMap((s) => (s.level === 'high' && s.id ? [{ name: s.name, id: s.id }] : [])),
      [...districts].sort((a, b) => b[1] - a[1])[0]?.[0],
    ) ?? undefined
  );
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
    .select('id, slug, name, state, county, lat, lng, boundary, page_data')
    .in('slug', wanted)
    .order('slug');
  if (error) throw new Error(error.message);
  const cities = ((data ?? []) as City[]).filter((c) => !missing || !c.page_data?.basics);
  for (const slug of slugs) {
    if (!cities.some((c) => c.slug === slug)) throw new Error(`${slug}: no such city`);
  }

  const schools: School[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: page, error: unread } = await sb
      .from('k12_schools')
      .select('name, level, city, lat, lng, id:raw->>st_schid')
      .order('id')
      .range(from, from + 999);
    if (unread) throw new Error(unread.message);
    schools.push(...((page ?? []) as School[]));
    if ((page ?? []).length < 1000) break;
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
        const [census, drives, connections, planning] = await Promise.all([
          or('census', fetchCityCensus(city.name, city.state)),
          at ? or('drives', cityDrives(at)) : null,
          at && city.state === 'GA'
            ? or('station and highway', cityConnections(at, OFFICIAL.rail, REGION.ramps))
            : null,
          figuresOnly ? null : or("what's next", askPlans(city)),
        ]);
        const blocks = census ? censusBlocks(census) : null;
        const people = yearlyPeople(OFFICIAL.people[city.state]?.[placeKey(city.name)]);
        const education = graduation(city, schools);
        const stats = [
          ...(people ? [people.stat] : []),
          ...(blocks?.stats ?? []).filter((s) => !people || s.label !== 'Population'),
        ];
        const police = city.county
          ? forceAt({ city: city.name, county: city.county, state: city.state }, FORCES)
          : null;
        const [anchor] = at ? anchorsAway(at, (ANCHORS[city.state] ?? []).slice(0, 1)) : [];
        const gettingAround = [
          ...(drives ?? []),
          ...(connections ?? []),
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
                compare: blocks.compare,
                growth: blocks.growth,
                sources: blocks.sources,
              }
            : {}),
          ...(stats.length > 0 ? { stats } : {}),
          ...(people
            ? {
                growth: people.growth,
                sources: [...(blocks?.sources.slice(0, 1) ?? []), people.growth.source],
              }
            : {}),
          ...(education ? { education } : {}),
          ...(gettingAround.length > 0 ? { gettingAround } : {}),
          ...(planning && planning.length > 0 ? { planning } : {}),
        });
        console.log(
          [
            `${city.slug} — ${basics.locationNote ?? ''}`,
            `  ${(basics.stats ?? []).map((s) => `${s.label} ${s.value}`).join(' · ') || 'no census figures'}`,
            `  ${basics.growth?.takeaway ?? ''} · ${(basics.education?.rows ?? []).map((r) => `${r.label} ${r.display}`).join(' · ')} · police ${police ? `${police.name} ${police.level}` : 'none'}`,
            `  ${(basics.gettingAround ?? []).map((g) => `${g.label} ${g.value}`).join(' · ')}`,
            ...(basics.planning ?? []).map((p) => `  next: ${p.title} — ${p.text}`),
            ...said.map((s) => `  MISSING ${s}`),
          ].join('\n'),
        );
        if (dry) continue;
        const { data: homes } = await sb
          .from('communities')
          .select('zip')
          .eq('city', city.name)
          .eq('state', city.state)
          .not('zip', 'is', null)
          .limit(1000);
        const zips = new Map<string, number>();
        for (const h of homes ?? []) zips.set(h.zip, (zips.get(h.zip) ?? 0) + 1);
        const zip = [...zips].sort((a, b) => b[1] - a[1])[0]?.[0];
        // Read again: another job may have written its own part meanwhile.
        const { data: now, error: reread } = await sb
          .from('cities')
          .select('page_data')
          .eq('id', city.id)
          .single();
        if (reread) throw new Error(`${city.slug}: ${reread.message}`);
        const { error: failed } = await sb
          .from('cities')
          .update({
            page_data: {
              ...((now.page_data ?? {}) as object),
              basics,
              ...(police ? { police } : {}),
              ...(zip ? { zip } : {}),
            },
          })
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
