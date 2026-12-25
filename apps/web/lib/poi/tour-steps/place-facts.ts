/**
 * The facts an in-town film is told from (phase1146): asked of Codex with
 * search, checked by a second run, kept on the run as `step_results.place_facts`
 * so a plan made again asks only about the places it has not asked about.
 *
 * On the Mac only, like the community research, and on the owner's ChatGPT
 * plan: when the allowance is spent the plan stops and says so.
 */

import { stamp } from '@/lib/content/stamps';
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';
import {
  type AskedPlace,
  type Fact,
  type FilmFacts,
  asChecked,
  checkPrompt,
  factsPrompt,
  listFacts,
  passageFor,
  readCheck,
  readFacts,
} from '../tour-orchestrator/place-facts';
import { type RunRow, type TourDb, saveStep } from './shared';

const PAGE_CHARS = 400_000;

/** A page's words; '' when it refuses, is not a page, or is not on the public web. */
async function wordsOf(url: string): Promise<string> {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:' || !/\.[a-z]{2,}$/i.test(hostname)) return '';
    const res = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) percho/1.0' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return '';
    return (await res.text())
      .slice(0, PAGE_CHARS)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(nbsp|#160);/g, ' ')
      .replace(/\s+/g, ' ');
  } catch {
    return '';
  }
}

export function factsOn(stepResults: unknown): FilmFacts | null {
  const kept = (stepResults as { place_facts?: FilmFacts } | null)?.place_facts;
  return kept?.neighborhood && kept.places ? kept : null;
}

export async function factsFor(
  sb: TourDb,
  run: RunRow,
  of: { name: string; city: string | null; state: string | null },
  places: readonly AskedPlace[],
  /** What to ask of the place as a whole: `aboutPlace`. */
  about: string,
): Promise<FilmFacts> {
  const kept = factsOn(run.step_results) ?? { neighborhood: [], places: {} };
  const fresh = places.filter((p) => !kept.places[p.id]);
  const neighborhood = kept.neighborhood.length === 0;
  if (fresh.length === 0 && !neighborhood) return kept;

  const label = run.entity_id;
  const asked = await runCodex(
    factsPrompt(of, fresh, neighborhood ? about : null, new Date().toISOString().slice(0, 10)),
    { model: RESEARCH_CODEX_MODEL, label: `facts ${label}`, place: of.name },
  );
  const found = readFacts(asked.text, fresh);
  if (!found) throw new Error('the search for facts gave no answer that could be read');

  const all = listFacts(found);
  let checked = found;
  if (all.length > 0) {
    const pages = new Map<string, string>();
    const sources = [...new Set(all.map((f) => f.source))];
    const texts = new Map(
      await Promise.all(sources.map(async (u) => [u, await wordsOf(u)] as const)),
    );
    // One passage a source: the stretch each of its facts points at.
    for (const u of sources) {
      const said = all
        .filter((f: Fact) => f.source === u)
        .map((f) => passageFor(texts.get(u) ?? '', f.fact))
        .filter(Boolean);
      if (said.length) pages.set(u, [...new Set(said)].join(' … '));
    }
    const check = await runCodex(checkPrompt(of, all, pages), {
      model: RESEARCH_CODEX_MODEL,
      label: `fact check ${label}`,
      place: of.name,
    });
    const ok = readCheck(check.text, all);
    if (!ok) throw new Error('the check of the facts gave no answer that could be read');
    checked = asChecked(found, ok);
    console.warn(`  facts: ${ok.size} of ${all.length} found again on a page`);
    for (const f of all) {
      const as = ok.get(f)?.fact;
      if (as !== f.fact) console.warn(`    ${as ? `now "${as}", was` : 'not found:'} ${f.fact}`);
    }
  }
  const facts: FilmFacts = {
    neighborhood: neighborhood ? checked.neighborhood : kept.neighborhood,
    // A place nothing was found for is kept as asked, so it is not asked again.
    places: {
      ...kept.places,
      ...Object.fromEntries(fresh.map((p) => [p.id, checked.places[p.id] ?? { facts: [] }])),
    },
  };
  await saveStep(sb, run, 'place_facts', facts);
  // Asked and checked now (phase1310): a plan whose places were all asked before returns above.
  await stamp(
    sb,
    { level: run.scope.kind, placeId: run.entity_id, runId: run.id, model: RESEARCH_CODEX_MODEL },
    ['place.facts'],
  );
  return facts;
}
