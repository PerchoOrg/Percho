import { readFileSync } from 'node:fs';
import { buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
/**
 * `research` step: what a place's film and page are made from, asked once of
 * the Codex plan with a search — a community's places, a city's highlights, a
 * metro area's chapters. The Mac's only (a subprocess): nothing runs it in a
 * request since phase1312, when the Gemini calls it began as were taken out.
 */
import {
  type AreaResearch,
  areaResearchGap,
  buildAreaResearchCheckPrompt,
  buildAreaResearchPrompt,
  checkedAreaResearch,
  isAreaUnit,
  parseAreaResearch,
} from '@/lib/cities/area-research';
import { askLong, jsonIn } from '@/lib/cities/ask';
import {
  buildCityResearchPrompt,
  groundingRedirects,
  parseCityResearch,
  withPages,
} from '@/lib/cities/city-research';
import { KIND_BUCKET } from '@/lib/cities/highlights';
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';
import type { Json } from '@/lib/supabase/database.types';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { parseCityProfile } from '@/lib/zod/city-profile';
import { cityTablesOf, filmedAsCity } from './scope';
import { type RunRow, type TourDb, asJson, bestEffortWrite, mustWrite } from './shared';

/** How an answer's places were found. `from_memory` is on answers kept from before phase1312. */
export type ResearchMode = 'grounded' | 'from_memory';
export interface ResearchAttempt {
  ok: boolean;
  text: string;
  error?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/** The search, asked once: an answer that names no place is a failure. PURE but for `call`. */
export async function researchOnPlan(
  call: (mode: ResearchMode) => Promise<ResearchAttempt>,
): Promise<
  ResearchAttempt & {
    mode: ResearchMode;
    parsed: ReturnType<typeof parseResearchJson>;
  }
> {
  const asked = await call('grounded');
  const parsed = asked.ok ? parseResearchJson(asked.text) : null;
  const found = parsed?.pois?.length ? parsed : null;
  return {
    ...asked,
    ok: found !== null,
    error: found ? undefined : (asked.error ?? 'the answer named no place'),
    mode: 'grounded',
    parsed: found,
  };
}

async function communityResearch(opts: {
  prompt: string;
  place: string;
  run: RunRow;
  sb: TourDb;
}): Promise<{
  ok: boolean;
  text: string;
  error?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}> {
  // Codex on the owner's ChatGPT plan since phase1139 (2026-12-22, on
  // `/demos/research-models-v1`: Opus over the API was $0.88 a community), and
  // nothing else since phase1312: a job with words is the plan's (CLAUDE.md
  // §11). A subprocess, so the Mac's only — the admin page's Research chip
  // leaves the step for the Mac (`COMMUNITY_MAC_STEPS`), where until then it
  // ran in the request on Gemini's Flash, with an answer from memory when the
  // search failed: a second, weaker standard for the same step.
  const model = RESEARCH_CODEX_MODEL;
  const prompt = opts.prompt;
  const startedAt = new Date().toISOString();
  const patchProgress = async (patch: Record<string, unknown>) => {
    const { data: run } = (await opts.sb
      .from(opts.run.scope.runsTable)
      .select('step_results')
      .eq('id', opts.run.id)
      .maybeSingle()) as { data: { step_results: Json } | null };
    if (!run) return;
    // JSONB column — the schema types it as `Json`, which admits primitives
    // and null, so narrow before spreading.
    const existing = (run.step_results ?? {}) as Record<string, Json>;
    await bestEffortWrite(
      'research progress',
      opts.sb
        .from(opts.run.scope.runsTable)
        .update({
          step_results: asJson({ ...existing, ...patch }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', opts.run.id),
    );
  };
  await patchProgress({
    research_progress: { status: 'running', started_at: startedAt, agents_done: [] },
  });

  // One agent (owner 2026-08-19). The pair existed to give `agreement` a
  // signal — a place both agents named scored higher — but they differed only
  // in temperature and returned near-identical lists, so scoring uses the
  // model's own `confidence` instead (see scorePoi). Its answer is kept under
  // the name it has had since it was Gemini's: every reader knows `gemini_a`.
  const AGENTS = [{ name: 'gemini_a' }];
  const results: Record<string, unknown> = {};
  const agentsDone: string[] = [];
  for (const { name } of AGENTS) {
    const call = async (): Promise<ResearchAttempt> => {
      try {
        const run = await runCodex(prompt, {
          model,
          label: `research ${opts.run.entity_id}`,
          place: opts.place,
        });
        return { ok: true, text: run.text, usage: { output_tokens: run.tokens ?? undefined } };
      } catch (err) {
        return { ok: false, text: '', error: (err as Error).message.slice(-500) };
      }
    };
    const attempt = await researchOnPlan(call);
    const { ok, text, error, usage } = attempt;
    agentsDone.push(name);
    await patchProgress({
      research_progress: {
        status: ok ? 'running' : 'failed',
        started_at: startedAt,
        agents_done: [...agentsDone],
        [`${name}_ok`]: ok,
        error,
      },
    });
    // The plan's allowance is spent, or Codex failed: the step stops here and
    // says so. Never on to a paid API, and never to a film cut from map places
    // (owner 2026-12-22: 「额度用完就停下来告诉你」).
    if (!ok) return { ok: false, text: '', error };
    results[name] = {
      ok,
      raw: ok ? text.slice(0, 20_000) : null,
      parsed: attempt.parsed,
      error: error ?? null,
      usage: usage ?? null,
      model,
      // How the places were found: by a search, always, since phase1312.
      mode: attempt.mode,
      grounded_error: null,
    };
  }
  return {
    ok: true,
    text: JSON.stringify(results),
    error: undefined,
  };
}

/**
 * A city's research (phase875): one long searching answer on the Codex plan
 * (phase1300 — owner: 「新city 调研也用codex」; Carbon's before) — places,
 * neighbourhoods, everyday places, how the city differs from its neighbours,
 * what living there trades off — that every later step of the city's film
 * stands on. See `lib/cities/city-research.ts`.
 *
 * Stored in the shape a community's research has, so `resolve`, the photo
 * steps and the admin header read it unchanged: every highlight that is a
 * place on the map is a `pois` entry (a neighbourhood is not — its photos
 * come from listing galleries), the highlights ride beside them for
 * `profile`, `story` and `script`, and the rest is `context` for `story`.
 */
type CitySearchArea = {
  id: string;
  name: string;
  state: string | null;
  lat: number | null;
  lng: number | null;
};

/**
 * Each search-redirect link to the page it leads to. Google answers 302 with
 * the page; a link that does not is left as it was and counted.
 */
async function resolveRedirects(links: readonly string[]) {
  const pages = new Map<string, string>();
  let failed = 0;
  for (let i = 0; i < links.length; i += 10) {
    await Promise.all(
      links.slice(i, i + 10).map(async (url) => {
        try {
          const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
          const to = res.headers.get('location');
          if (to && /^https?:\/\//.test(to)) pages.set(url, to);
          else failed++;
        } catch {
          failed++;
        }
      }),
    );
  }
  return { pages, failed };
}

async function cityResearch(
  sb: TourDb,
  city: CitySearchArea,
): Promise<{ ok: boolean; text: string; error?: string; prompt: string }> {
  // How the other cities' films open, so this one's telling is its own
  // (phase896) — not another row of the same city's.
  const { data: rows } = await sb
    .from('cities')
    .select('name, profile, geo_unit_id')
    .neq('name', city.name)
    .not('profile', 'is', null);
  const others = (rows ?? []).flatMap((c) => {
    // An area's film is not a city's (phase1262). Areas have their own table
    // since phase1303; this keeps out a row left in `cities` from before it.
    if (isAreaUnit(c.geo_unit_id)) return [];
    const opening = parseCityProfile(c.profile)?.film.lines[0]?.say;
    return opening ? [{ city: c.name, opening }] : [];
  });
  const prompt = buildCityResearchPrompt(city, others);
  const model = RESEARCH_CODEX_MODEL;
  // An answer already paid for and kept on the Mac (`keepAnswer`, phase1022.2)
  // is read instead of asking again (phase1022.9): `CITY_RESEARCH_ANSWER=<file>`.
  const kept = process.env.CITY_RESEARCH_ANSWER;
  const keptValue = kept ? jsonIn(readFileSync(kept, 'utf8')) : null;
  if (kept && keptValue === null) {
    return {
      ok: true,
      prompt,
      text: JSON.stringify({
        gemini_a: { model, ok: false, parsed: null, error: `${kept}: no JSON in the kept answer` },
      }),
    };
  }
  const asked =
    keptValue !== null
      ? {
          ok: true as const,
          value: keptValue,
          usage: { input: 0, output: 0, thinking: 0 },
          seconds: 0,
          continued: 0,
        }
      : await askLong(prompt, {
          model,
          grounded: true,
          reasoning: 'high',
          timeoutMs: 40 * 60 * 1000,
          label: `research ${city.id}`,
          place: city.name,
        });
  const run = {
    model,
    usage: asked.usage,
    seconds: asked.seconds,
    continued: asked.continued,
    mode: 'codex',
    raw: null,
    grounded_error: null,
  };
  if (!asked.ok) {
    return {
      ok: true,
      prompt,
      text: JSON.stringify({ gemini_a: { ...run, ok: false, parsed: null, error: asked.error } }),
    };
  }
  const links = groundingRedirects(asked.value);
  const { pages, failed } = await resolveRedirects(links);
  const research = parseCityResearch(withPages(asked.value, pages));
  const { highlights } = research;
  const places = highlights.filter((h) => h.kind !== 'homes').length;
  const ok = places >= 8;
  const parsed = {
    narrative_angle: research.narrative_angle,
    community_site: research.city_site,
    visit_site: research.visit_site,
    known: research.known,
    highlights,
    pois: highlights
      .map((h, i) => ({ h, i }))
      .filter(({ h }) => h.kind !== 'homes')
      .map(({ h, i }) => ({
        name: h.name,
        bucket: KIND_BUCKET[h.kind],
        why: h.fact,
        // Which highlight a resolved place is: `resolve` keeps this note.
        shot_note: `highlight:${i}`,
        source: h.source ?? '',
        confidence: h.url && h.quote ? 'high' : 'medium',
      })),
    buckets_deliberately_skipped: research.skipped,
    context: research.context,
  };
  return {
    ok: true,
    prompt,
    text: JSON.stringify({
      gemini_a: {
        ...run,
        ok,
        parsed: ok ? parsed : null,
        error: ok ? null : `only ${places} place(s) found`,
        links: { found: links.length, resolved: pages.size, failed },
      },
    }),
  };
}

/** The tour bucket an area place is filed under (`city_pois.intent_bucket`), by its chapter. */
const AREA_BUCKET = {
  where: 'civic',
  budget: 'other',
  commute: 'transit',
  costs: 'civic',
  living: 'outdoor',
} as const;

/**
 * An area's research (phase1262): one searching run on the Codex plan, as a
 * community's is — the owner's rule for research since 2026-12-22 (「每次用api
 * 做research 太贵了」). A spent allowance fails the step; nothing paid stands in.
 * The answer is kept in the slot every later step reads (`gemini_a`).
 *
 * Since phase1407 a second run holds every fact against its page before the
 * answer is kept (`askAreaResearch`): a film prints these figures. A check
 * that fails fails the step, as the ask's own failure does — a research is not
 * kept unchecked.
 */
/** An area as its research is asked: by name, and by the Census Bureau's count of it where its row has one. */
interface AreaAsked {
  id: string;
  name: string;
  state: string | null;
  censusName?: string | null;
  counties?: number | null;
}

export async function askAreaResearch(area: AreaAsked) {
  const model = RESEARCH_CODEX_MODEL;
  const run = await runCodex(buildAreaResearchPrompt(area), {
    model,
    reasoning: 'high',
    label: `research ${area.id}`,
    place: area.name,
    timeoutMs: 40 * 60 * 1000,
  });
  const found = parseAreaResearch(jsonIn(run.text));
  // A research too thin for a film is told as it is: nothing of it is checked.
  if (areaResearchGap(found)) return { run, research: found, checked: null };
  const check = await runCodex(buildAreaResearchCheckPrompt(area, found), {
    model,
    label: `research check ${area.id}`,
    place: area.name,
    timeoutMs: 30 * 60 * 1000,
  });
  const held = checkedAreaResearch(found, check.text);
  return {
    run,
    research: held.research,
    checked: {
      fixed: held.fixed,
      dropped: held.dropped,
      closed: held.closed,
      seconds: check.seconds,
      tokens: check.tokens,
    },
  };
}

/** How the Census Bureau names and counts an area: nothing for a row that has neither. */
async function censusOf(
  sb: TourDb,
  areaId: string,
): Promise<{ censusName?: string; counties?: number }> {
  const { data } = await sb
    .from('metro_areas')
    .select('census_name, counties')
    .eq('id', areaId)
    .maybeSingle();
  return {
    ...(data?.census_name ? { censusName: data.census_name } : {}),
    ...(data?.counties?.length ? { counties: data.counties.length } : {}),
  };
}

async function areaResearch(
  area: AreaAsked,
): Promise<{ ok: boolean; text: string; error?: string; prompt: string }> {
  const prompt = buildAreaResearchPrompt(area);
  const model = RESEARCH_CODEX_MODEL;
  let run: Awaited<ReturnType<typeof runCodex>>;
  let research: AreaResearch;
  let checked: Awaited<ReturnType<typeof askAreaResearch>>['checked'];
  try {
    ({ run, research, checked } = await askAreaResearch(area));
  } catch (err) {
    const error = (err as Error).message.slice(-500);
    return {
      ok: true,
      prompt,
      text: JSON.stringify({ gemini_a: { model, ok: false, parsed: null, error } }),
    };
  }
  const gap = areaResearchGap(research);
  const parsed = {
    narrative_angle: research.opening,
    community_site: research.site,
    area: research,
    pois: research.places.map((p, i) => ({
      name: p.name,
      // Looked up on the map with the city it stands in, not the area's name.
      locality: [p.city, p.state || area.state].filter(Boolean).join(', '),
      bucket: AREA_BUCKET[p.chapter],
      why: p.shows,
      shot_note: `highlight:${i}`,
      source: p.url ?? '',
      confidence: 'high',
    })),
  };
  return {
    ok: true,
    prompt,
    text: JSON.stringify({
      gemini_a: {
        model,
        mode: 'codex',
        seconds: run.seconds,
        searches: run.searches,
        usage: { output_tokens: run.tokens ?? undefined },
        // What the check against the pages did: put right, dropped, unread.
        ...(checked ? { checked } : {}),
        ok: !gap,
        parsed: gap ? null : parsed,
        // The answer as it came, when it cannot be used: for a look, never a second call.
        ...(gap ? { raw: run.text.slice(0, 60_000) } : {}),
        error: gap,
      },
    }),
  };
}

function parseResearchJson(raw: string): { narrative_angle?: string; pois?: unknown[] } | null {
  const extracted = extractJsonObject(raw);
  if (!extracted) return null;
  try {
    const parsed = JSON.parse(extracted);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.pois)) {
      return parsed as { narrative_angle?: string; pois?: unknown[] };
    }
    return null;
  } catch {
    return null;
  }
}

export async function runResearch(
  sb: TourDb,
  run: RunRow,
): Promise<{
  ok: boolean;
  started: boolean;
  error?: string;
  communitySite?: string | null;
  /** Set when the grounded search did not supply the places (phase561). */
  fellBack?: { to: 'memory' | 'map'; why: string };
}> {
  // Reuse a previous result — agents cost money. But only a SUCCESSFUL one: a
  // failed attempt still writes agent_research (with the error on it), and the
  // old check saw that field and refused to retry, so a transient 404 or
  // timeout wedged the step until someone edited the database.
  const previous = run.step_results.agent_research as
    | { agents?: Record<string, { ok?: boolean }> }
    | undefined;

  // A city (phase318) has no `city` / `zip` column — its name is the city.
  // An area's row (phase1303) is read as a city's, from its own table.
  const cityLike = filmedAsCity(run.scope);
  const { data: place } = (await (cityLike
    ? sb
        .from(cityTablesOf(run.scope).place)
        .select('id, name, state, lat, lng, website')
        .eq('id', run.entity_id)
    : sb
        .from('communities')
        .select('id, name, city, state, zip, lat, lng, website')
        .eq('id', run.entity_id)
  ).maybeSingle()) as {
    data: {
      id: string;
      name: string;
      city?: string | null;
      state: string | null;
      zip?: string | null;
      lat: number | null;
      lng: number | null;
      website: string | null;
    } | null;
  };
  if (!place) {
    return { ok: false, started: false, error: `${run.scope.kind} not found` };
  }
  const community = {
    ...place,
    city: cityLike ? place.name : (place.city ?? null),
    zip: place.zip ?? null,
  };
  // Its facts are not asked for here any more: they are a step of their own,
  // straight after this one (`tour-steps/facts.ts`, phase1307), so that a run
  // which carries an earlier research asks for them too.
  if (previous && Object.values(previous.agents ?? {}).some((a) => a?.ok)) {
    return { ok: true, started: false };
  }

  // Asked of the Codex plan, for minutes: the Mac's, whatever is researched.
  if (process.env.VERCEL) {
    return { ok: false, started: false, error: 'Research runs on the Mac.' };
  }
  const communityPrompt = buildResearchPrompt(community);
  const area = run.scope.kind === 'area';
  const result: { ok: boolean; text: string; error?: string; prompt?: string } = cityLike
    ? area
      ? await areaResearch({ ...community, ...(await censusOf(sb, community.id)) })
      : await cityResearch(sb, community)
    : await communityResearch({ prompt: communityPrompt, place: community.name, run, sb });
  if (!result.ok) {
    return { ok: false, started: false, error: result.error ?? 'research failed' };
  }

  const parsed = JSON.parse(result.text) as Record<string, unknown>;
  const research = {
    community: {
      name: community.name,
      city: community.city,
      state: community.state,
      zip: community.zip,
      lat: community.lat,
      lng: community.lng,
      // An area's places are looked up across the whole metro (`resolve`).
      ...(area ? { area: true } : {}),
    },
    // The question actually asked.
    prompt: result.prompt ?? communityPrompt,
    agents: parsed,
    // A city's failed research, where the admin chip reads a Mac step's
    // outcome (`macStepState`).
    ...(cityLike && !(parsed as { gemini_a?: { ok?: boolean } }).gemini_a?.ok
      ? {
          error: (parsed as { gemini_a?: { error?: string } }).gemini_a?.error ?? 'research failed',
        }
      : {}),
    // Same reason as saveStep's stamp: the panel cannot otherwise tell a fresh
    // result from one produced by an older prompt.
    ran_at: new Date().toISOString(),
  };
  await mustWrite(
    'save agent_research',
    sb
      .from(run.scope.runsTable)
      .update({
        step_results: asJson({ ...run.step_results, agent_research: research }),
        updated_at: new Date().toISOString(),
      })
      .eq('id', run.id),
  );

  // Persist the community's own site on the COMMUNITY, not just in this run's
  // blob. It is a durable fact about the place — the page its best photos come
  // from — and every re-run rediscovers it at token cost while
  // `communities.website` stays null. Aberdeen's 31 hand-picked photos came
  // from a URL nobody ever recorded.
  //
  // Only fills a blank. An address entered by a person outranks the model's
  // guess, and a later run must not overwrite it.
  const site = Object.values(parsed as Record<string, { parsed?: { community_site?: unknown } }>)
    .map((a) => a?.parsed?.community_site)
    .find((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u));
  if (site && !community.website) {
    await bestEffortWrite(
      'save community website',
      sb.from(run.scope.entityTable).update({ website: site }).eq('id', community.id),
    );
  }

  // List the pages the ingest step could read, NOW — the community's own site
  // ticked, everyone else's not. Doing it here rather than inside `ingest` is
  // what lets the owner choose before anything is fetched (2026-08-23: "can
  // you give me the candidate website urls that we got from agent research? so
  // i can select"). Best-effort: research succeeded, and a bookkeeping failure
  // must not turn that into a failed step.
  // Communities only: website ingest has no city tables (phase318).
  if (run.scope.kind === 'community') {
    try {
      const { seedPhotoSources } = await import('./ingest');
      await seedPhotoSources(sb, community.id, parsed);
    } catch (err) {
      console.error('[community-tour] seeding photo sources failed:', err);
    }
  }

  // Said out loud: the step goes on either way (`resolve` fills from the map),
  // and "done" over a failed search is how a film was cut from map places
  // alone with nobody the wiser.
  const agent = (
    parsed as Record<
      string,
      { ok?: boolean; mode?: string; error?: string | null; grounded_error?: string | null }
    >
  ).gemini_a;
  if (cityLike && !agent?.ok) {
    return { ok: false, started: true, error: agent?.error ?? 'research failed' };
  }
  const fellBack = !agent?.ok
    ? { to: 'map' as const, why: agent?.error ?? 'research failed' }
    : agent.mode === 'from_memory'
      ? { to: 'memory' as const, why: agent.grounded_error ?? 'search failed' }
      : undefined;
  return {
    ok: true,
    started: true,
    communitySite: site ?? null,
    ...(fellBack ? { fellBack } : {}),
  };
}

/**
 * The research a new run can start from, read off an earlier run of the same
 * community (phase707), or null when that run's research failed. PURE.
 *
 * Only the model's answer is carried. `resolve` runs again on it: against the
 * place library that is a few searches, and it is where the fill and the
 * community's own places come from — an answer resolved in September would
 * keep September's seventeen places.
 */
export function carriedResearch(stepResults: unknown): Record<string, unknown> | null {
  const research = (stepResults as { agent_research?: unknown } | null)?.agent_research as
    | { agents?: Record<string, { ok?: boolean } | null> }
    | undefined;
  const answered = Object.values(research?.agents ?? {}).some((a) => a?.ok);
  return answered ? { agent_research: research } : null;
}
