/**
 * `assemble` step — turn the planned shot list into a `tour_assemblies` row
 * for the render worker to concat.
 */
import { readAreaCard } from '@/lib/cities/area-figures';
import { creditOf } from '@/lib/feed/photo-credits';
import { scriptOntoRow } from './city-draft';
import { type TourScope, assembliesTableOf, cityTablesOf, filmedAsCity, ownerOf } from './scope';
import { type RunRow, type TourDb, asJson, saveStep, setRunStatus } from './shared';

/** The date an off-air cut carries: older than any film on show. */
export const OFF_AIR_AT = '2026-09-01T00:00:00Z';

/** Whether a cut is off air: dated `OFF_AIR_AT`, whatever the zone it is printed in. */
export const isOffAir = (createdAt: string) => Date.parse(createdAt) === Date.parse(OFF_AIR_AT);

/**
 * Put an off-air cut on show (phase843): date it now, so it is the newest
 * ready film of its place. A city created by the pipeline is `inactive` until
 * its first film is put on show; this is where it becomes `active`.
 *
 * An area's too since phase1461, when it got a card and a page — but only
 * once its card's figures are stored (`pnpm area:figures`): an area on show
 * without them would be on no card, and its page would have none to print.
 */
export async function putOnShow(
  sb: TourDb,
  scope: TourScope,
  assemblyId: string,
): Promise<{ ok: true } | { error: string; message: string }> {
  const { data: row } = (await sb
    .from(assembliesTableOf(scope))
    .select(`id, status, created_at, ${scope.idColumn}`)
    .eq('id', assemblyId)
    .maybeSingle()) as unknown as {
    data: ({ id: string; status: string; created_at: string } & Record<string, string>) | null;
  };
  if (!row) return { error: 'not_found', message: 'No such cut.' };
  if (row.status !== 'ready') {
    return { error: 'not_ready', message: `This cut is ${row.status}, not ready.` };
  }
  if (!isOffAir(row.created_at))
    return { error: 'on_show', message: 'This cut is already on show.' };
  if (scope.kind === 'area') {
    const { data: area } = (await sb
      .from('metro_areas')
      .select('page_data')
      .eq('id', row[scope.idColumn] as string)
      .maybeSingle()) as unknown as { data: { page_data: unknown } | null };
    if (!readAreaCard(area?.page_data)) {
      return {
        error: 'no_figures',
        message:
          'This area has no card figures stored — run `pnpm area:figures <slug>` first; its card is made of them.',
      };
    }
  }
  const { error } = await sb
    .from(assembliesTableOf(scope))
    .update({ created_at: new Date().toISOString() })
    .eq('id', assemblyId);
  if (error) return { error: 'update_failed', message: error.message };
  if (scope.kind !== 'community') {
    await sb
      .from(cityTablesOf(scope).place)
      .update({ status: 'active' })
      .eq('id', row[scope.idColumn] as string)
      .eq('status', 'inactive');
  }
  return { ok: true };
}

export async function runAssemble(
  sb: TourDb,
  run: RunRow,
  _photoIds?: string[],
  _engine?: string,
  approve?: boolean,
  /**
   * The Neighborhood Spotlight this cut is for (phase440): the worker draws
   * that agent's watermark and end card and, when chosen, voices it in the
   * agent's own voice. Community films only.
   */
  agentFilmId?: string,
  /**
   * Which voices to cut a Spotlight in (phase471), one assembly row each so
   * the Spotlight switches between them at once (owner: 「应该保持两个版本
   * 随时切换」). Default: Percho's, plus the agent's ONLY where the agent
   * has asked for it on this Spotlight — set to their voice, or already cut
   * in it. The agent's voice is a paid feature (owner 2026-11-29: 「这是收费的
   * 不是所有的都出两版 每个都需要用户手动选择才会生成」, phase472).
   */
  voices?: ReadonlyArray<'percho' | 'agent'>,
  /**
   * Cut the film without putting it on show (phase841): the row is dated
   * `OFF_AIR_AT`, so the newest-ready rule keeps the film already live until
   * `scripts/admin/film-review.ts live` re-dates it. The owner reviews every
   * render before it goes live (2026-12-09: 「对每次渲染完先让我review」).
   */
  offAir = false,
) {
  // Final shot list is computed + persisted by the photos step (owner 2026-08-17).
  const photosStep = run.step_results.photos as
    | {
        resolved_poi_ids?: string[];
        shots?: unknown[];
        dropped?: unknown[];
        narration?: { voice?: string; segments?: unknown[] };
        bgm?: { path?: string; title?: string | null } | null;
      }
    | undefined;
  const shots = photosStep?.shots;
  if (!Array.isArray(shots) || shots.length === 0) {
    return {
      error: 'no_shots',
      message: 'No final shot list yet — run the photos step first (it selects 2 per POI).',
    };
  }
  const dropped = photosStep?.dropped ?? [];
  const narration =
    photosStep?.narration && (photosStep.narration.segments?.length ?? 0) > 0
      ? photosStep.narration
      : null;
  const bgm = photosStep?.bgm?.path ? photosStep.bgm : null;

  // How many planned shots will be MISSING from the film.
  //
  // A shot is missing only when its photo has no ready clip AT ALL. The
  // planned engine not being rendered is not enough: the worker falls back —
  // seedance first, then the planned engine, then any ready row — so a photo
  // planned for Ken Burns still renders from the DepthFlow or Seedance clip it
  // already has (owner 2026-08-20: "do we have other render clips, we should
  // use what we have"; it already did).
  //
  // Counting exact photo+engine matches, which is what this first did, would
  // have warned about two Aberdeen shots that render perfectly well — one of
  // them from a Seedance clip already paid for.
  //
  // The warning still matters: the worker SKIPS a photo with nothing ready and
  // says so only in its own log, which is how a 29-clip tour shipped as 19 in
  // phase69.
  const planned = shots as Array<{ photo_id: string; engine: string }>;
  const photoIds = [...new Set(planned.map((sh) => sh.photo_id))];
  // Each Google photo's author, carried on its clip for the phone to credit on
  // the frame (phase1067, `lib/feed/photo-credits.ts`).
  const { data: sourced } = (await sb
    .from('poi_photos')
    .select('id, source, attribution')
    .in('id', photoIds)) as {
    data: Array<{ id: string; source: string | null; attribution: unknown }> | null;
  };
  const creditById = new Map((sourced ?? []).map((p) => [p.id, creditOf(p)]));
  const credited = (shots as Array<Record<string, unknown>>).map((sh) => {
    const credit = creditById.get(String(sh.photo_id)) ?? null;
    return credit ? { ...sh, credit } : sh;
  });
  const { data: clipRows } = (await sb
    .from('photo_clips')
    .select('photo_id, status')
    .in('photo_id', photoIds)
    .eq('status', 'ready')) as { data: Array<{ photo_id: string }> | null };
  const haveSomething = new Set((clipRows ?? []).map((c) => c.photo_id));
  const notReady = planned.filter((sh) => !haveSomething.has(sh.photo_id)).length;

  if (approve) {
    // A film made the city's way keeps its script on its run until a cut of
    // it is asked for (phase1308, `lib/cities/film-draft.ts`): on /review
    // that is the render after a pass. Now the place's row takes it.
    // Not a trial run's (phase1403): its cut is for looking at, and the film
    // on show goes on playing over the row's own script.
    const onRow =
      filmedAsCity(run.scope) && !run.step_results.trial ? await scriptOntoRow(sb, run) : null;
    if (onRow && !onRow.written && onRow.why) {
      console.warn(`${run.scope.logPrefix} the script is not on the row: ${onRow.why}`);
    }
    const spotlight = agentFilmId && run.scope.kind === 'community' ? agentFilmId : null;
    const cuts: Array<'percho' | 'agent' | null> = spotlight
      ? [...(voices ?? (await spotlightVoices(sb, spotlight)))]
      : [null];
    // The talking portrait (phase475) goes on every cut of a Spotlight that
    // asked for it.
    const portrait = spotlight ? await spotlightPortrait(sb, spotlight) : false;
    const { data: inserted, error: insErr } = (await sb
      .from(assembliesTableOf(run.scope))
      .insert(
        cuts.map((voice) => ({
          ...ownerOf(run.scope, run.entity_id),
          run_id: run.id,
          status: 'pending',
          ...(offAir ? { created_at: OFF_AIR_AT } : {}),
          ordered_clips: asJson(credited),
          photos_dropped: asJson(dropped),
          // Carried, not recomputed: the script belongs to the cut it was written
          // against, and `shots` above is that same cut.
          narration: narration ? asJson(narration) : null,
          // The planner's pick. Null leaves the worker to choose, which is what
          // every assembly written before this did.
          bgm: bgm ? asJson(bgm) : null,
          ...(spotlight ? { agent_film_id: spotlight, narration_voice: voice, portrait } : {}),
        })),
      )
      .select('id')) as { data: Array<{ id: string }> | null; error: { message: string } | null };
    if (insErr) return { error: 'insert_failed', message: insErr.message };
    await setRunStatus(sb, run, 'assembled');
    await saveStep(sb, run, 'assemble', { approved: true, ordered: shots, dropped, notReady });
    return {
      approved: true,
      ordered: shots,
      dropped,
      notReady,
      narrated: narration?.segments?.length ?? 0,
      assemblyIds: (inserted ?? []).map((r) => r.id),
      ...(onRow?.written ? { scriptOnRow: onRow.fundamentals } : {}),
      ...(onRow && !onRow.written && onRow.why ? { scriptNotOnRow: onRow.why } : {}),
    };
  }

  await saveStep(sb, run, 'assemble', { approved: false, ordered: shots, dropped, notReady });
  return { approved: false, ordered: shots, dropped, notReady };
}

/** Percho's voice, and the agent's when they have recorded one. */
async function spotlightVoices(
  sb: TourDb,
  agentFilmId: string,
): Promise<Array<'percho' | 'agent'>> {
  const [{ data }, { count }] = await Promise.all([
    sb
      .from('agent_films')
      .select('narration, agents(voice_id)')
      .eq('id', agentFilmId)
      .maybeSingle() as unknown as Promise<{
      data: { narration: string; agents: { voice_id: string | null } | null } | null;
    }>,
    sb
      .from('tour_assemblies')
      .select('id', { count: 'exact', head: true })
      .eq('agent_film_id', agentFilmId)
      .eq('narration_voice', 'agent'),
  ]);
  const asked = data?.narration === 'agent' || (count ?? 0) > 0;
  return data?.agents?.voice_id && asked ? ['percho', 'agent'] : ['percho'];
}

/** Whether a Spotlight asked for the talking portrait. */
async function spotlightPortrait(sb: TourDb, agentFilmId: string): Promise<boolean> {
  const { data } = await sb
    .from('agent_films')
    .select('portrait')
    .eq('id', agentFilmId)
    .maybeSingle();
  return data?.portrait ?? false;
}

// ─── dispatcher ─────────────────────────────────────────────────────────────
