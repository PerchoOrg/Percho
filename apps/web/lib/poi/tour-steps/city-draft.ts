import { isAreaUnit } from '@/lib/cities/area-research';
/**
 * Where a city film's script is read and written (phase1308): the draft on
 * its run, the row when a cut is asked for, and the run a re-telling starts
 * on. The rules and their reasons are in `lib/cities/film-draft.ts`; this is
 * the database around them. A metro area's film is made the same way, from
 * its own tables.
 */
import {
  type FilmScript,
  type RowOnCut,
  carryForRetelling,
  draftOf,
  rowOnCut,
  withDraft,
} from '@/lib/cities/film-draft';
import { parseCityProfile } from '@/lib/zod/city-profile';
import { type TourScope, cityTablesOf, filmedAsCity, ownerOf, runsTableOf } from './scope';
import { type RunRow, type TourDb, asJson, getRun, mustWrite } from './shared';

export interface Script {
  film: FilmScript;
  /** Where it was read from, and so where a change to it is written. */
  from: 'draft' | 'row';
  /** The place's name. */
  name: string;
}

/**
 * The script of a run's film: its draft, or — for a run from before drafts
 * were kept, and a profile written by hand — the place's row, as `plan` has
 * always read it. Null when there is neither.
 */
export async function readScript(sb: TourDb, run: RunRow): Promise<Script | null> {
  const { data: place } = await sb
    .from(cityTablesOf(run.scope).place)
    .select('name, profile')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!place) return null;
  // The run as it stands, not the caller's copy of it: a send-back's swap is
  // stored a moment before `plan` reads the script it changed.
  const fresh = (await getRun(sb, run.id, run.scope))?.step_results ?? run.step_results;
  const draft = draftOf(fresh);
  if (draft) return { film: draft, from: 'draft', name: place.name };
  const onRow = parseCityProfile(place.profile)?.film;
  return onRow ? { film: onRow, from: 'row', name: place.name } : null;
}

/**
 * The script written again where it was read from. A draft is merged onto a
 * re-read of the run, as `saveStep` merges: the column is one JSON value.
 */
export async function storeScript(
  sb: TourDb,
  run: RunRow,
  from: Script['from'],
  film: FilmScript,
): Promise<void> {
  const of = cityTablesOf(run.scope);
  if (from === 'draft') {
    const base = (await getRun(sb, run.id, run.scope))?.step_results ?? run.step_results;
    const now = new Date().toISOString();
    await mustWrite(
      'store the script on its run',
      sb
        .from(run.scope.runsTable)
        .update({
          step_results: asJson({ ...base, script: withDraft(base.script, film, now) }),
          updated_at: now,
        })
        .eq('id', run.id),
    );
    return;
  }
  const { data: place } = await sb
    .from(of.place)
    .select('profile')
    .eq('id', run.entity_id)
    .maybeSingle();
  const profile = parseCityProfile(place?.profile);
  if (!profile) throw new Error('the place has no profile to keep its script in');
  await mustWrite(
    'store the script on its row',
    sb
      .from(of.place)
      .update({ profile: asJson({ ...profile, film }) })
      .eq('id', run.entity_id),
  );
}

/**
 * A cut of this run is asked for: its draft goes on the place's row
 * (`rowOnCut`), and the run notes when. Nothing to do for a run with no
 * draft. A draft the row cannot take is said, never thrown: the cut is of the
 * run's plan either way.
 */
export async function scriptOntoRow(
  sb: TourDb,
  run: RunRow,
): Promise<{ written: false; why?: string } | { written: true; fundamentals: 'run' | 'row' }> {
  if (!filmedAsCity(run.scope)) return { written: false };
  const of = cityTablesOf(run.scope);
  const { data: place } = await sb
    .from(of.place)
    .select('profile')
    .eq('id', run.entity_id)
    .maybeSingle();
  const base = (await getRun(sb, run.id, run.scope))?.step_results ?? run.step_results;
  const next: RowOnCut | null = rowOnCut({ row: place?.profile, stepResults: base });
  if (!next) return { written: false };
  if (!next.ok) return { written: false, why: next.why };
  await mustWrite(
    'put the script on the row',
    sb
      .from(of.place)
      .update({
        profile: asJson(next.profile),
        ...(next.description ? { description: next.description } : {}),
      })
      .eq('id', run.entity_id),
  );
  const now = new Date().toISOString();
  await mustWrite(
    'note when the script went on the row',
    sb
      .from(run.scope.runsTable)
      .update({
        step_results: asJson({
          ...base,
          script: { ...(base.script as Record<string, unknown>), adopted_at: now },
        }),
        updated_at: now,
      })
      .eq('id', run.id),
  );
  return { written: true, fundamentals: next.fundamentals };
}

/** The steps that write a film's script or its plan: on a run already cut, they are a re-telling. */
export const RETELLING_STEPS: ReadonlySet<string> = new Set(['script', 'cards', 'section', 'plan']);

/** A cut that exists or is on its way: a failed one is no film. */
const CUT = ['ready', 'pending', 'processing', 'held'];

/**
 * The run a re-telling works on. A run nothing has been cut from is its own;
 * one that has been cut is left as its film's record, and a new run carries
 * what it holds (`carryForRetelling`). Asked twice — a send-back tried again —
 * it gives the same new run, until that one is cut too.
 */
export async function retellingRun(
  sb: TourDb,
  scope: TourScope,
  placeId: string,
  runId: string,
): Promise<{ runId: string; carriedFrom: string | null }> {
  if (!filmedAsCity(scope)) return { runId, carriedFrom: null };
  const of = cityTablesOf(scope);
  const cutOf = async (id: string) => {
    const { data, error } = await sb
      .from(of.cuts)
      .select('updated_at')
      .eq('run_id', id)
      .in('status', CUT)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error) throw new Error(`${of.cuts}: ${error.message}`);
    return data?.[0]?.updated_at ?? null;
  };
  const cutAt = await cutOf(runId);
  if (!cutAt) return { runId, carriedFrom: null };

  const { data: begun, error: begunError } = await sb
    .from(of.runs)
    .select('id')
    .eq(of.id, placeId)
    .eq('step_results->>carried_from', runId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (begunError) throw new Error(`${of.runs}: ${begunError.message}`);
  const earlier = begun?.[0]?.id;
  if (earlier && !(await cutOf(earlier))) return { runId: earlier, carriedFrom: runId };

  const old = await getRun(sb, runId, scope);
  if (!old) throw new Error(`run ${runId} vanished`);
  const { data: place } = await sb.from(of.place).select('profile').eq('id', placeId).maybeSingle();
  const { data: made, error } = await sb
    .from(runsTableOf(scope))
    .insert({
      ...ownerOf(scope, placeId),
      // Where a planned run stands: its photographs fetched and read.
      status: 'tagging',
      step_results: asJson(
        carryForRetelling({
          stepResults: old.step_results,
          from: runId,
          cutAt,
          rowFilm: parseCityProfile(place?.profile)?.film ?? null,
        }),
      ),
    })
    .select('id')
    .single();
  if (error || !made) throw new Error(`could not start the re-telling's run: ${error?.message}`);
  return { runId: made.id, carriedFrom: runId };
}

/**
 * The films of the other cities, each as its script stands now: the newest
 * draft a run of it keeps, else its row. A script being written is told the
 * orders they tell their sections in, and a draft waiting on /review counts
 * as much as a film on show — fifteen cities told again in one evening would
 * otherwise not see one another. Another row of the same city (a preview
 * copy, phase891) is not another city.
 */
export async function otherCitiesFilms(
  sb: TourDb,
  cityId: string,
  cityName: string,
): Promise<FilmScript[]> {
  const { data: cities } = await sb
    .from('cities')
    .select('id, name, profile, geo_unit_id')
    .neq('id', cityId)
    .neq('name', cityName);
  const { data: runs } = (await sb
    .from('city_tour_runs')
    .select('city_id, film:step_results->script->film')
    .not('step_results->script->film', 'is', null)
    .order('created_at', { ascending: false })) as unknown as {
    data: Array<{ city_id: string; film: unknown }> | null;
  };
  const drafts = new Map<string, FilmScript>();
  for (const r of runs ?? []) {
    if (drafts.has(r.city_id)) continue;
    const film = draftOf({ script: { film: r.film } });
    if (film) drafts.set(r.city_id, film);
  }
  return (cities ?? []).flatMap((c) => {
    // An area's film has sections of its own (phase1262). Areas have their
    // own table since phase1303; this keeps out a row left in `cities`.
    if (isAreaUnit(c.geo_unit_id)) return [];
    const film = drafts.get(c.id) ?? parseCityProfile(c.profile)?.film;
    return film ? [film] : [];
  });
}
