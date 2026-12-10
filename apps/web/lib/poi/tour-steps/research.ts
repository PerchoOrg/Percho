/**
 * `research` step — dual Gemini grounding calls (gemini_a / gemini_b).
 *
 * Runs INLINE on Vercel: plain HTTP to Gemini, no local CLI. ~5-10s total,
 * comfortably under the platform function timeout.
 *
 * (That was the two-agent version. The one grounded call it became takes
 * 100-330 s — see `researchWithFallback`.)
 */
import { request } from 'node:https';
import { KNOWN_PLACES_ASK, buildResearchPrompt } from '@/lib/ai/community-tour-prompt';
import { askJson } from '@/lib/cities/ask';
import {
  type CityHighlight,
  HIGHLIGHT_PARTS,
  type HighlightPart,
  KIND_BUCKET,
  buildCityHighlightsPrompt,
  highlightsFromStory,
  parseHighlights,
} from '@/lib/cities/highlights';
import type { Json } from '@/lib/supabase/database.types';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { type RunRow, type TourDb, asJson, bestEffortWrite, mustWrite } from './shared';

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/**
 * How long the grounded call may take. `fetch` gave it 300 s — undici's limit
 * on waiting for response headers, which a non-streaming call only sends when
 * it is finished — and the owner's Nottingham Gate Spotlight lost its research
 * twice to it: replayed, Gemini answered at 300.3 s and 332 s (12k tokens of
 * search results read, 14k of thinking, for a 1.5k answer). phase561.
 * On Vercel the function itself ends at 300 s, so the search gives way sooner
 * and leaves time for the fallback.
 */
const GROUNDED_TIMEOUT_MS = process.env.VERCEL ? 240_000 : 600_000;
const MEMORY_TIMEOUT_MS = 50_000;

export type ResearchMode = 'grounded' | 'from_memory';
export interface ResearchAttempt {
  ok: boolean;
  text: string;
  error?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/**
 * The grounded search, and when it fails or names no place, the same question
 * answered from the model's memory. PURE but for `call`.
 *
 * The second answer takes ~23 s (thinking capped, no search) and may name a
 * place that has closed; `resolve` looks every name up on Google Maps and
 * drops what is not there. Before this a failed search was reported as "done"
 * and the film was cut from `fillSurroundings` alone — 21 map places, none
 * chosen for the community.
 */
export async function researchWithFallback(
  call: (mode: ResearchMode) => Promise<ResearchAttempt>,
): Promise<
  ResearchAttempt & {
    mode: ResearchMode;
    parsed: ReturnType<typeof parseResearchJson>;
    grounded_error?: string;
  }
> {
  const named = (a: ResearchAttempt) => {
    const parsed = a.ok ? parseResearchJson(a.text) : null;
    return parsed?.pois?.length ? parsed : null;
  };
  const grounded = await call('grounded');
  const groundedParsed = named(grounded);
  if (groundedParsed) return { ...grounded, mode: 'grounded', parsed: groundedParsed };
  const groundedError = grounded.error ?? 'the answer named no place';

  const memory = await call('from_memory');
  const memoryParsed = named(memory);
  return {
    ...memory,
    ok: memoryParsed !== null,
    error: memoryParsed ? undefined : (memory.error ?? 'the answer named no place'),
    mode: 'from_memory',
    parsed: memoryParsed,
    grounded_error: groundedError,
  };
}

/** POST JSON over node:https — no limit but the one given. */
export function postJson(
  url: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: 'POST', headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () =>
        resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }),
      );
      res.on('error', reject);
    });
    const timer = setTimeout(
      () => req.destroy(new Error(`no answer after ${Math.round(timeoutMs / 1000)} s`)),
      timeoutMs,
    );
    req.on('error', reject);
    req.on('close', () => clearTimeout(timer));
    req.end(body);
  });
}

/**
 * One prompt, answered from the model's memory — no search, a capped answer.
 * For the page's place notes (`tour-steps/around.ts`, phase698): the research
 * model, about 1k tokens out.
 */
export async function askFromMemory(
  prompt: string,
  maxOutputTokens: number,
): Promise<ResearchAttempt> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, text: '', error: 'GEMINI_API_KEY not set' };
  const model = process.env.GEMINI_RESEARCH_MODEL ?? 'gemini-3.7-flash';
  try {
    const res = await postJson(
      `${GEMINI_API_BASE}/${model}:generateContent`,
      { 'x-goog-api-key': key, 'content-type': 'application/json' },
      JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens,
          thinkingConfig: { thinkingBudget: 1024 },
        },
      }),
      MEMORY_TIMEOUT_MS,
    );
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, text: '', error: `Gemini HTTP ${res.status}: ${res.text.slice(0, 400)}` };
    }
    const data = JSON.parse(res.text) as {
      candidates?: Array<{ content?: { parts?: { text?: string; thought?: boolean }[] } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const answer =
      data.candidates?.[0]?.content?.parts?.find((p) => p.text && !p.thought)?.text ?? '';
    if (!answer) return { ok: false, text: '', error: 'Gemini returned no text content' };
    return {
      ok: true,
      text: answer,
      usage: {
        input_tokens: data.usageMetadata?.promptTokenCount ?? 0,
        output_tokens: data.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  } catch (err) {
    return { ok: false, text: '', error: (err as Error).message.slice(0, 500) };
  }
}

async function geminiResearch(opts: {
  prompt: string;
  run: RunRow;
  sb: TourDb;
}): Promise<{
  ok: boolean;
  text: string;
  error?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}> {
  // Its own env var, NOT the shared GEMINI_MODEL: that is set to
  // gemini-3.5-flash-lite for the cheap high-volume callers, and reading it
  // here would silently drag research back down.
  //
  // The owner picked Pro on 2026-08-19, but Pro ships only as
  // `gemini-3.1-pro-preview` and that endpoint returned 503 "experiencing high
  // demand" on the first two attempts. A preview model behind an overloaded
  // endpoint is the wrong thing to put a production step on, so the default is
  // the newest stable flash. Measured on Aberdeen with the rewritten prompt:
  //   flash-lite  12 POIs / 8 buckets
  //   3.7-flash   14 POIs / 9 buckets
  // Most of the gain came from the prompt, not the model — the same prompt on
  // flash-lite went from 5 POIs to 12. Set GEMINI_RESEARCH_MODEL to
  // gemini-3.1-pro-preview to try Pro once its capacity settles.
  const model = process.env.GEMINI_RESEARCH_MODEL ?? 'gemini-3.7-flash';
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, text: '', error: 'GEMINI_API_KEY not set' };
  const prompt = opts.prompt;
  const url = `${GEMINI_API_BASE}/${model}:generateContent`;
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

  // One agent, on the strongest model (owner 2026-08-19). The pair existed to
  // give `agreement` a signal — a place both agents named scored higher — but
  // they differed only in temperature and returned near-identical lists: on
  // Aberdeen, 3 of each agent's 5 POIs were the same place, so the second call
  // bought almost nothing. Scoring now uses the model's own `confidence`
  // instead (see scorePoi). Kept as a list so a second, differently-briefed
  // agent can be added later without restructuring.
  const AGENTS = [{ name: 'gemini_a', temperature: 0.5 }];
  const results: Record<string, unknown> = {};
  const agentsDone: string[] = [];
  for (const { name, temperature } of AGENTS) {
    const call = async (mode: ResearchMode): Promise<ResearchAttempt> => {
      try {
        const res = await postJson(
          url,
          { 'x-goog-api-key': key, 'content-type': 'application/json' },
          JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            ...(mode === 'grounded' ? { tools: [{ google_search: {} }] } : {}),
            generationConfig: {
              temperature,
              maxOutputTokens: 8000,
              ...(mode === 'from_memory' ? { thinkingConfig: { thinkingBudget: 2048 } } : {}),
            },
          }),
          mode === 'grounded' ? GROUNDED_TIMEOUT_MS : MEMORY_TIMEOUT_MS,
        );
        if (res.status < 200 || res.status >= 300) {
          return {
            ok: false,
            text: '',
            error: `Gemini HTTP ${res.status}: ${res.text.slice(0, 400)}`,
          };
        }
        const data = JSON.parse(res.text) as {
          candidates?: Array<{ content?: { parts?: { text?: string; thought?: boolean }[] } }>;
          usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };
        const answer =
          data.candidates?.[0]?.content?.parts?.find((p) => p.text && !p.thought)?.text ?? '';
        if (!answer) return { ok: false, text: '', error: 'Gemini returned no text content' };
        return {
          ok: true,
          text: answer,
          usage: {
            input_tokens: data.usageMetadata?.promptTokenCount ?? 0,
            output_tokens: data.usageMetadata?.candidatesTokenCount ?? 0,
          },
        };
      } catch (err) {
        return { ok: false, text: '', error: (err as Error).message.slice(0, 500) };
      }
    };
    const attempt = await researchWithFallback(call);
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
    results[name] = {
      ok,
      raw: ok ? text.slice(0, 20_000) : null,
      parsed: attempt.parsed,
      error: error ?? null,
      usage: usage ?? null,
      // How the places were found, and why the search was not used (phase561).
      mode: attempt.mode,
      grounded_error: attempt.grounded_error ?? null,
    };
  }
  return {
    ok: true,
    text: JSON.stringify(results),
    error: undefined,
  };
}

/**
 * A city's research (phase849): its highlights, asked in two searching calls
 * at once — what the city IS, and what living there is made of — because one
 * answer of forty cited places runs past the model's output limit. From the
 * command line a call is asked again once if its answer cannot be read.
 *
 * The answer is stored in the shape a community's research has, so `resolve`,
 * the photo steps and the admin header read it unchanged: every highlight
 * that is a place on the map is a `pois` entry (a neighbourhood is not — its
 * photos come from listing galleries), and the highlights themselves ride
 * beside them for the `profile` and `script` steps.
 */
type CitySearchArea = {
  name: string;
  state: string | null;
  lat: number | null;
  lng: number | null;
};

/** The two searching calls for a city's highlights, merged by name. */
async function findCityHighlights(city: CitySearchArea) {
  const ask = async (part: HighlightPart) => {
    const prompt = buildCityHighlightsPrompt(
      city,
      part,
      part === 'living' ? KNOWN_PLACES_ASK : undefined,
    );
    const first = await askJson(prompt, { grounded: true, maxOutputTokens: 16_000 });
    // In a request there is time for one answer, not two (the function ends
    // at 300 s); the step is run again from the page instead.
    if (first.ok || process.env.VERCEL) return first;
    return askJson(prompt, { grounded: true, maxOutputTokens: 16_000 });
  };
  const parts = Object.keys(HIGHLIGHT_PARTS) as HighlightPart[];
  const answers = await Promise.all(parts.map(ask));
  const read = answers.flatMap((a) => (a.ok ? [a.value as Record<string, unknown>] : []));
  const failed = answers.flatMap((a, i) => (a.ok ? [] : [`${parts[i]}: ${a.error}`]));

  const highlights: CityHighlight[] = [];
  for (const answer of read) {
    for (const h of parseHighlights(answer)) {
      if (!highlights.some((x) => x.name.toLowerCase() === h.name.toLowerCase())) {
        highlights.push(h);
      }
    }
  }
  const first = (key: string) =>
    read.map((a) => a[key]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  return { highlights, read, failed, first };
}

async function cityHighlightResearch(
  city: CitySearchArea,
): Promise<{ ok: boolean; text: string; error?: string }> {
  const { highlights, read, failed, first } = await findCityHighlights(city);
  const ok = highlights.length >= 8;
  const parsed = {
    narrative_angle: first('narrative_angle') ?? '',
    community_site: first('city_site'),
    visit_site: first('visit_site'),
    known: read.flatMap((a) => (Array.isArray(a.known) ? a.known : [])),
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
    buckets_deliberately_skipped: [],
  };
  const error = ok
    ? (failed[0] ?? null)
    : `only ${highlights.length} highlight(s) found${failed.length ? ` — ${failed.join('; ')}` : ''}`;
  return {
    ok: true,
    text: JSON.stringify({
      gemini_a: {
        ok,
        raw: null,
        parsed: ok ? parsed : null,
        error,
        usage: null,
        mode: 'grounded',
        grounded_error: null,
      },
    }),
  };
}

/**
 * The direction's places in the research answer's shape, so `resolve` and the
 * fetch steps read them unchanged. The city's sites are its own row's and
 * the visitors' site an earlier research found — they are facts about the
 * city, not about this film.
 *
 * The direction names 7–10 places; a city met for the first time had nothing
 * else (Milton, phase866: 7 places, 53 photos, a script that could not be
 * written — Roswell's had lived on earlier runs' 30 places). So the wide
 * search runs too, and its places follow the direction's: the direction's
 * keep their `highlight:<i>` numbers, the rest are material to choose from.
 */
async function storyResearch(
  sb: TourDb,
  cityId: string,
  story: Parameters<typeof highlightsFromStory>[0],
  area: CitySearchArea,
): Promise<{ ok: boolean; text: string; error?: string }> {
  const directed = highlightsFromStory(story);
  const wide = await findCityHighlights(area);
  const highlights = [...directed];
  for (const h of wide.highlights) {
    if (!highlights.some((x) => x.name.toLowerCase() === h.name.toLowerCase())) {
      highlights.push(h);
    }
  }
  const [{ data: city }, { data: earlier }] = await Promise.all([
    sb.from('cities').select('website').eq('id', cityId).maybeSingle(),
    sb
      .from('city_tour_runs')
      .select('step_results')
      .eq('city_id', cityId)
      .not('step_results->agent_research', 'is', null)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);
  const sites = (earlier ?? [])
    .map(
      (r) =>
        (
          r.step_results as {
            agent_research?: {
              agents?: { gemini_a?: { parsed?: { community_site?: string; visit_site?: string } } };
            };
          }
        ).agent_research?.agents?.gemini_a?.parsed,
    )
    .find((p) => p?.visit_site || p?.community_site);
  const parsed = {
    narrative_angle: (story as { angle?: string }).angle ?? '',
    community_site: city?.website ?? sites?.community_site ?? wide.first('city_site'),
    visit_site: sites?.visit_site ?? wide.first('visit_site'),
    known: wide.read.flatMap((a) => (Array.isArray(a.known) ? a.known : [])),
    highlights,
    pois: highlights
      .map((h, i) => ({ h, i }))
      .filter(({ h }) => h.kind !== 'homes')
      .map(({ h, i }) => ({
        name: h.name,
        bucket: KIND_BUCKET[h.kind],
        why: h.fact,
        shot_note: `highlight:${i}`,
        source: h.source ?? '',
        confidence: i < directed.length || (h.url && h.quote) ? 'high' : 'medium',
      })),
    buckets_deliberately_skipped: [],
  };
  return {
    ok: true,
    text: JSON.stringify({
      gemini_a: {
        ok: true,
        raw: null,
        parsed,
        error: null,
        usage: null,
        mode: 'story',
        grounded_error: null,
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
  if (previous && Object.values(previous.agents ?? {}).some((a) => a?.ok)) {
    return { ok: true, started: false };
  }

  // A city (phase318) has no `city` / `zip` column — its name is the city.
  const { data: place } = (await (run.scope.kind === 'city'
    ? sb.from('cities').select('id, name, state, lat, lng, website').eq('id', run.entity_id)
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
    city: run.scope.kind === 'city' ? place.name : (place.city ?? null),
    zip: place.zip ?? null,
  };
  const prompt =
    run.scope.kind === 'city'
      ? buildCityHighlightsPrompt(community, 'identity')
      : buildResearchPrompt(community);

  // A city whose direction is set (phase856): its places are the story's,
  // then the wide search's (phase866). Without one, research finds the
  // highlights itself.
  const story = run.step_results.story as Parameters<typeof highlightsFromStory>[0] | undefined;
  const result =
    run.scope.kind === 'city'
      ? story?.highlights?.length
        ? await storyResearch(sb, place.id, story, community)
        : await cityHighlightResearch(community)
      : await geminiResearch({ prompt, run, sb });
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
    },
    prompt,
    agents: parsed,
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
  if (run.scope.kind === 'city' && !agent?.ok) {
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
