/**
 * The stamps of what was made before stamps were kept (phase1309): which
 * version each part of a place's content stands on, worked out afterwards.
 *
 * Two ways, said in a row's `basis`:
 *   · `read` — a community's research keeps the prompt it was asked with, so
 *     its version is read off that text (`promptKey`, phase1297). Exact.
 *   · `date` — everything else kept a date at most. The version is the one
 *     that had begun by then (`versionAt`): right where a track's history is
 *     written down by the day, and 0 for what is older than a track's first.
 *     So for the prompts that have had a track since phase1310 — a city's
 *     profile, script, cards and section, an area's script, the scenes, a
 *     film's place facts and its lines: by when the run's step last kept a
 *     result (`step_results.<step>.ran_at`).
 *
 * Nothing is asked again and nothing of a place's content is touched: these
 * are records. `scripts/admin/backfill-content-stamps.ts` writes them, and
 * writes them again whole when it is run again. PURE.
 */
import { promptKey, researchVersionOf } from '@/lib/ai/research-versions';
import type { Level } from './parts';
import { type TrackKey, versionAt } from './versions';

export interface HistoryStamp {
  level: Level;
  place_id: string;
  track: TrackKey;
  version: number;
  model: string | null;
  run_id: string | null;
  made_at: string;
  basis: 'read' | 'date';
}

/** What a run kept of each step, as far as a stamp needs it. */
export interface HistoryRun {
  id: string;
  placeId: string;
  research?: {
    prompt: string | null;
    ranAt: string | null;
    ok: boolean;
    model: string | null;
  };
  /** When the plan was made: `step_results.photos.ran_at` of a run that has lines. */
  plannedAt?: string | null;
  /** A city's or an area's script. */
  scriptedAt?: string | null;
  /** The places around, with their sentences. */
  aroundAt?: string | null;
  /** A community film told from facts: the run names a telling (`step_results.telling.key`). */
  told?: boolean;
  /**
   * When a step last kept a result that was work done — no error, no step
   * passed over — by the key it keeps it under (`ASKED_BY_STEP`).
   */
  askedAt?: Readonly<Record<string, string | null | undefined>>;
}

/**
 * The steps that ask with a prompt of their own track (phase1310), by the key
 * each keeps its result under in a run. A community film's lines are not
 * here: `plan` writes them, by one prompt or another (`stampsOfRun`).
 */
export const ASKED_BY_STEP: Record<Level, Readonly<Record<string, readonly TrackKey[]>>> = {
  community: { place_facts: ['place.facts'] },
  city: {
    profile: ['city.profile'],
    story: ['city.story'],
    shots: ['city.shots'],
    fingerprint: ['scenes'],
    script: ['city.script'],
    cards: ['city.cards'],
    section: ['city.section'],
  },
  area: { fingerprint: ['scenes'], script: ['area.script'] },
};

const RESEARCH_TRACK: Record<Level, TrackKey> = {
  community: 'research',
  city: 'city.research',
  area: 'area.research',
};
const FILM_RULES: Record<Level, TrackKey> = {
  community: 'plan.rules',
  city: 'city.film.rules',
  area: 'area.film.rules',
};

/** When the first told script was asked for: a telling named by a run before it was a brief to the narration. */
const TOLD_SINCE = '2026-12-22T20:33';

/** The stamps one run's kept steps stand for. */
export function stampsOfRun(level: Level, run: HistoryRun): HistoryStamp[] {
  const out: HistoryStamp[] = [];
  const row = (
    track: TrackKey,
    version: number,
    made_at: string,
    basis: 'read' | 'date',
    model: string | null = null,
  ): HistoryStamp => ({
    level,
    place_id: run.placeId,
    track,
    version,
    model,
    run_id: run.id,
    made_at,
    basis,
  });

  const r = run.research;
  if (r?.ok && r.ranAt) {
    if (level === 'community') {
      // The wording it was asked with says which; one no list knows is told by its day.
      const known = researchVersionOf(promptKey(r.prompt ?? ''));
      out.push(
        known !== undefined
          ? row('research', known, r.ranAt, 'read', r.model)
          : row('research', versionAt('research', r.ranAt), r.ranAt, 'date', r.model),
      );
    } else {
      const track = RESEARCH_TRACK[level];
      out.push(row(track, versionAt(track, r.ranAt), r.ranAt, 'date', r.model));
    }
  }
  const filmedAt = level === 'community' ? run.plannedAt : (run.scriptedAt ?? run.plannedAt);
  if (filmedAt) {
    const track = FILM_RULES[level];
    out.push(row(track, versionAt(track, filmedAt), filmedAt, 'date'));
  }
  if (level !== 'area' && run.aroundAt)
    out.push(row('around.notes', versionAt('around.notes', run.aroundAt), run.aroundAt, 'date'));
  for (const [step, tracks] of Object.entries(ASKED_BY_STEP[level])) {
    const at = run.askedAt?.[step];
    if (at) for (const track of tracks) out.push(row(track, versionAt(track, at), at, 'date'));
  }
  // A community film's lines were written with its plan: told from facts where
  // the run names a telling, narrated over the cut where it names none. Before
  // the told script began, a telling was a brief to the narration. A film told
  // again by `retell` keeps no mark of it in its run, and reads here as told. The
  // told script's own track ended with it (phase1419): `lines.retell` is a told film's.
  if (level === 'community' && run.plannedAt) {
    const told = run.told === true && run.plannedAt.slice(0, 16) >= TOLD_SINCE;
    const track: TrackKey = told ? 'lines.retell' : 'lines.narration';
    out.push(row(track, versionAt(track, run.plannedAt), run.plannedAt, 'date'));
  }
  return out;
}

/**
 * A community's facts as they stand: its newest answer, on the one track of
 * its facts, by when it was made. What was found before the track's first
 * version — the drafts, asked inside a research or alone — stands on 0
 * (phase1342; until then the drafts were versions 1 to 4, told apart by who
 * asked and when they were worded).
 */
export function stampsOfFacts(
  placeId: string,
  newest: { askedBy: string; foundAt: string; wordedAt: string | null },
): HistoryStamp[] {
  const version = versionAt('facts', newest.foundAt);
  return [
    {
      level: 'community',
      place_id: placeId,
      track: 'facts',
      version,
      model: null,
      run_id: null,
      made_at:
        newest.wordedAt && newest.wordedAt > newest.foundAt ? newest.wordedAt : newest.foundAt,
      basis: 'date',
    },
  ];
}
