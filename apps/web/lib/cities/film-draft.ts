/**
 * A city film's script as a DRAFT on its run (phase1308), and when it reaches
 * the city's row. PURE — the reads and writes are in
 * `lib/poi/tour-steps/city-draft.ts`.
 *
 * Until now the `script` step wrote the script straight onto the row
 * (`cities.profile.film`, with the page's fundamentals and `description`)
 * before anybody had looked at it, and the run kept a summary. `plan` and a
 * send-back then edited the row in place. So a re-telling of a city on show
 * changed its row while the old film still played, the only way back was a
 * copy somebody had made by hand, and nothing said which script a film on
 * show had been cut from. Owner, 2026-12-25, of the audit: a change is the
 * size of what it changes, and a film is not planned again once passed
 * (CLAUDE.md §11).
 *
 * Now:
 *   · `script` keeps the whole film on the run, `step_results.script.film`.
 *     `plan`, `cards`, `section` and a send-back's swaps read and write it
 *     there. A metro area's is the same, on its own tables.
 *   · The row takes the film when a cut is asked for (`assemble`) — on
 *     /review that is the render after a pass. The page's fundamentals go on
 *     the row with it only when the row has none, or when the `profile` step
 *     was run for this telling (`rowOnCut`): a re-telling alone leaves them.
 *   · A run from before this — its script only ever in the row — has no
 *     draft: it reads the row and writes the row, as it always did.
 *   · A re-telling of a film that has been cut starts a run of its own, which
 *     carries the first one's research, places, photos and script
 *     (`carryForRetelling`): the run behind a film on show is not written
 *     again, so its dates and its stamps are that film's.
 */
import { type CityProfile, cityProfileSchema } from '@/lib/zod/city-profile';

export type FilmScript = CityProfile['film'];

/** A film's script by itself: what a draft holds, and what `cards` and `section` check before storing one. */
export const filmScriptSchema = cityProfileSchema.shape.film;
const fundamentalsSchema = cityProfileSchema.omit({ film: true });

type Steps = Record<string, unknown> | null | undefined;
const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** The film a run's `script` step keeps; null on a run from before, or one whose script was refused. */
export function draftOf(stepResults: Steps): FilmScript | null {
  const parsed = filmScriptSchema.safeParse(record(record(stepResults)?.script)?.film);
  return parsed.success ? parsed.data : null;
}

/** A run's `script` result with its film written again: by `plan`, a send-back, `cards`, `section`. */
export function withDraft(script: unknown, film: FilmScript, at: string): Record<string, unknown> {
  return { ...(record(script) ?? {}), film, edited_at: at };
}

/**
 * Whether the pipeline wrote this run's script — the run holds a `script`
 * result — as against a profile written by hand, whose run has none. `plan`
 * swaps a rejected photo and leaves out one with people only in the first.
 */
export function pipelineWrote(stepResults: Steps): boolean {
  return Boolean(record(record(stepResults)?.script));
}

/** Whether a run's `photos` holds a city film's plan: shots cut from its script by `plan`. */
export function holdsCityPlan(photos: unknown): boolean {
  const step = record(photos);
  return (
    Boolean(record(record(step?.plan)?.city_film)) &&
    Array.isArray(step?.shots) &&
    step.shots.length > 0
  );
}

/**
 * Whether the pick of photographs `tag` ends on may be written to a run's
 * `photos`. A community's film is that pick; a city's or an area's is its
 * script cut by `plan`, and once the run holds that plan a `tag` — after a
 * late photo fetch, say — leaves it alone. Until phase1308 it wrote the
 * community's kind of shot list over it.
 */
export function tagMayPickShots(kind: 'community' | 'city' | 'area', photos: unknown): boolean {
  return kind === 'community' || !holdsCityPlan(photos);
}

/** Whether a run's plan is still the board a reviewer passed: the same photographs in the same order. */
export function sameShots(
  shown: readonly string[],
  shots: ReadonlyArray<{ photo_id?: string }> | null | undefined,
): boolean {
  const planned = (shots ?? []).map((s) => s.photo_id ?? '');
  return planned.length === shown.length && planned.every((id, i) => id === shown[i]);
}

/**
 * Whether the `profile` step was run for this telling: on this run itself (not
 * carried from the run it re-tells), and since the run's script last went on
 * the row.
 */
function fundamentalsAsked(stepResults: Steps): boolean {
  const profile = record(record(stepResults)?.profile);
  if (!profile || profile.carried_from) return false;
  const ran = text(profile.ran_at);
  const adopted = text(record(record(stepResults)?.script)?.adopted_at);
  return Boolean(ran) && (!adopted || (ran as string) > adopted);
}

export type RowOnCut =
  | {
      ok: true;
      profile: CityProfile;
      /** Where the page's fundamentals are from: the run's `profile` step, or the row as it stood. */
      fundamentals: 'run' | 'row';
      /** The row's `description`, when the fundamentals are the run's. */
      description?: string;
    }
  | { ok: false; why: string };

/**
 * The row as a cut of this run leaves it: the draft's film, over the row's
 * own fundamentals — or the run's, when the row has none yet (a city's first
 * film) or the `profile` step was run for this telling. An area has no
 * `profile` step: its script keeps the page's stand-in parts beside the film.
 * Null when the run has no draft: the row already is its script.
 */
export function rowOnCut(input: { row: unknown; stepResults: Steps }): RowOnCut | null {
  const film = draftOf(input.stepResults);
  if (!film) return null;
  const steps = record(input.stepResults);
  const onRow = fundamentalsSchema.safeParse(input.row);
  const onRun = fundamentalsSchema.safeParse(
    record(steps?.profile)?.fundamentals ?? record(steps?.script)?.fundamentals,
  );
  const fromRun = onRun.success && (!onRow.success || fundamentalsAsked(input.stepResults));
  const fundamentals = fromRun ? onRun.data : onRow.success ? onRow.data : null;
  if (!fundamentals) {
    return {
      ok: false,
      why: 'the row has no fundamentals and the run has none to give — run the profile step',
    };
  }
  const profile = cityProfileSchema.safeParse({ ...fundamentals, film });
  if (!profile.success) {
    return { ok: false, why: profile.error.issues[0]?.message ?? 'the profile does not fit' };
  }
  return {
    ok: true,
    profile: profile.data,
    fundamentals: fromRun ? 'run' : 'row',
    ...(fromRun ? { description: profile.data.summary.slice(0, 600) } : {}),
  };
}

/**
 * What a cut left on a run, which is that cut's and not the next telling's.
 * `cards` and `section` are the notes of changes made to the old script.
 */
const NOT_CARRIED = new Set([
  'generate',
  'assemble',
  'page',
  'cards',
  'section',
  'active',
  'last_generate_request',
  'regenerate_all',
]);

/**
 * What a re-telling's run starts with: everything the run it re-tells holds
 * but its cut — the research, the places, the photographs, the plan (a
 * send-back keeps the shots nobody marked) and the script. A script that was
 * only ever in the row (`rowFilm`) is taken from there. The `profile` step's
 * answer is marked as carried, unless it was run again after the film was cut
 * (`cutAt`): then it was asked for, and its fundamentals go on the row with
 * the next film.
 */
export function carryForRetelling(input: {
  stepResults: Steps;
  /** The run being re-told. */
  from: string;
  /** When its newest cut was made. */
  cutAt: string;
  /** The script on the place's row, for a run that kept none. */
  rowFilm: FilmScript | null;
}): Record<string, unknown> {
  const steps = record(input.stepResults) ?? {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(steps)) if (!NOT_CARRIED.has(key)) out[key] = value;
  out.carried_from = input.from;
  const profile = record(steps.profile);
  if (profile && !((text(profile.ran_at) ?? '') > input.cutAt)) {
    out.profile = { ...profile, carried_from: input.from };
  }
  // A profile written by hand has no `script` result, and gets no draft: its
  // script's home is the row.
  const script = record(steps.script);
  const film = script ? (draftOf(steps) ?? input.rowFilm) : null;
  if (script && film) {
    // Not the next telling's: when this one reached the row, and a refusal's notes.
    const { adopted_at: _a, error: _e, problems: _p, draft: _d, ...rest } = script;
    out.script = { ...rest, film };
  }
  return out;
}
