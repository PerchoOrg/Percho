/**
 * The `facts` step (phase1307): a place's Good to know and Trade-off asked for
 * by themselves, on the Codex plan, and put in plain words.
 *
 * Owner 2026-12-25: 「facts应该要放到在管线里自动化 在research之后」, and 「facts需要
 * 加到所有层级」. Until now a community's were a call inside `runResearch`, so
 * they were asked only when research itself was — and a film's run that
 * carries an earlier research does not run it. 1,305 communities researched
 * and waiting for a board would never have been asked alone. A failed ask was
 * a line in a log. A city and a metro area had no such thing.
 *
 * Where it stands in a film's steps: a community's straight after `research`;
 * a city's after `profile`, so the ask can be told what the page prints
 * already; a metro area's after `research`. The place is asked once
 * (`factsOnce`): a second run of the step words what is still unworded and
 * asks nothing.
 *
 * A failure stops no film. It is saved on the run as `{ error }` — the admin's
 * chip turns red — and leaves the place unasked, so the next run of the step
 * asks again; a render runs the step before the page is built, and a
 * community's page with no facts and no ask on record is held there
 * (`exploreIssues`).
 *
 * The Mac's only: there is no Codex on Vercel.
 */
import { type FactsDone, factsOnce } from '@/lib/communities/facts-ask';
import { buildFactsPrompt } from '@/lib/communities/own-lines';
import {
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
} from '@/lib/communities/wider-facts';
import { type RunRow, type TourDb, saveStep } from './shared';

export type FactsStepResult =
  | ({ ok: true } & FactsDone)
  /** Not asked: why. The film goes on; the step asks again the next time it runs. */
  | { ok: false; not_asked: string }
  | { skipped: string }
  | { error: string; message: string };

/** The place a run films, and how it is asked — by the kind of film. */
async function asking(
  sb: TourDb,
  run: RunRow,
): Promise<{
  place: { id: string; name: string; city?: string | null; state?: string | null };
  prompt: () => string;
} | null> {
  if (run.scope.kind === 'community') {
    const { data: c } = await sb
      .from('communities')
      .select('id, name, city, state, website')
      .eq('id', run.entity_id)
      .maybeSingle();
    return c ? { place: c, prompt: () => buildFactsPrompt(c) } : null;
  }
  if (run.scope.kind === 'city') {
    const { data: c } = await sb
      .from('cities')
      .select('id, name, state, county, website, profile')
      .eq('id', run.entity_id)
      .maybeSingle();
    if (!c) return null;
    // What the page prints: this run's `profile` step, else the city's own row.
    const made = (run.step_results.profile as { fundamentals?: unknown } | null)?.fundamentals;
    return {
      place: c,
      prompt: () =>
        buildCityFactsPrompt({
          name: c.name,
          state: c.state,
          county: c.county,
          website: c.website,
          printed: printedOnCityPage(made ?? c.profile),
        }),
    };
  }
  const { data: a } = await sb
    .from('metro_areas')
    .select('id, name, state, states, core_city, census_name, counties, website')
    .eq('id', run.entity_id)
    .maybeSingle();
  return a
    ? {
        // Its core city goes with it: the check says "the metro area around Atlanta, GA".
        place: { id: a.id, name: a.name, city: a.core_city, state: a.state },
        prompt: () =>
          buildAreaFactsPrompt({
            name: a.name,
            coreCity: a.core_city,
            state: a.state,
            censusName: a.census_name,
            states: a.states,
            counties: a.counties.length,
            website: a.website,
          }),
      }
    : null;
}

export async function runFacts(sb: TourDb, run: RunRow): Promise<FactsStepResult> {
  if (process.env.VERCEL) return { skipped: 'asked on the Mac: the Codex plan is not on Vercel' };
  const of = await asking(sb, run);
  if (!of) return { error: 'not_found', message: `${run.scope.kind} not found` };
  try {
    const done = await factsOnce(sb, run.scope.kind, of.place, of.prompt);
    await saveStep(sb, run, 'facts', done);
    return { ok: true, ...done };
  } catch (err) {
    const why = (err as Error).message.slice(-300);
    await saveStep(sb, run, 'facts', { error: why });
    return { ok: false, not_asked: why };
  }
}
