/**
 * `filter` step — reject what CANNOT be used, then open the review gate.
 *
 * The fourth of the four steps "Fetch & Tag" was split into (2026-08-23), and
 * the one that ends the automated half.
 *
 * NOTHING HERE APPROVES ANYTHING. Two different questions were sharing the
 * `status` column: "is this photo usable at all" is policy and measurable
 * quality, which the pipeline can answer before the owner looks; "does it go
 * in the film" is the shot list, which only exists after planning — so `plan`
 * is what writes 'approved', and approved therefore means exactly "in the
 * current cut" (owner 2026-08-19: "approved can not be 82!!"). Everything in
 * between stays 'pending': usable, not chosen, available for him to promote.
 *
 * Only rows still 'pending' are touched. A verdict the owner has already given
 * is his, and a re-run must not quietly overturn it.
 *
 * A CITY judges and writes on its own rows (`city_poi_photos`, phase343): what
 * communities decided about a shared photo is theirs, and the city reaches its
 * own verdict from the same tags.
 *
 * The gate at the end is the point. Automated filters cut the pile down; they
 * do not make the editorial call. Owner 2026-08-19, defining the workflow:
 * "for each community, you will do the heavy lift work, including agent
 * research and fetch photos, tagging, and initial filtering, then i will do
 * second manual review of approved and rejected ones, after that, you can
 * continue on the planning, clip generation and assembly."
 */
import { cityVerdict } from '@/lib/cities/photo-verdict';
import { readCityVerdictRows, writeCityVerdicts } from '@/lib/cities/photo-verdict-store';
import { tourPoiIds } from '../tour-poi-set';
import { filmedAsCity } from './scope';
import { type RunRow, type TourDb, mustWrite, saveStep, setRunStatus } from './shared';
import { type PhotoPlace, initialVerdict } from './shots';

export async function runFilter(
  sb: TourDb,
  run: RunRow,
  /**
   * What to do about photos the tagger never managed to describe.
   *
   * Standalone — the owner clicking a Filter button — an untagged photo means
   * tagging has not finished, and judging early is worse than not judging (see
   * the guard below). Called from the end of `runTag`, it means something
   * else: tagging DID reach every photo and some of them failed, and blocking
   * on those would jam the gate shut for ever, because `tagPoiPhoto` only
   * stamps `tagged_at` on success (vision-tagger.ts) so a photo with a dead
   * storage path never stops being untagged.
   */
  opts: { untaggedIsFatal?: boolean } = {},
) {
  const { untaggedIsFatal = true } = opts;
  const resolve = run.step_results.resolve as
    | { resolved?: Array<{ place_id: string }> }
    | undefined;

  // The same set `tag` judged, derived the same way. Fetching, tagging and
  // judging have to cover one set or the difference shows up as rows that
  // contradict themselves — four photos once came back marked unusable by the
  // tagger and stayed 'pending', which the table renders as a red "rejected"
  // sitting in the Pending section (owner 2026-08-20: "i see some rejected
  // photos in the pending section").
  const poiIds = [...(await tourPoiIds(sb, run.entity_id, resolve?.resolved, run.scope))];
  if (poiIds.length === 0) {
    return { error: 'no_pois', message: 'Nothing to filter — run the fetch steps first.' };
  }

  // A city's verdicts are its own, and an area's (phase1303): on its own table.
  const cityRows = filmedAsCity(run.scope)
    ? await readCityVerdictRows(sb, run.entity_id, run.scope)
    : null;

  type Judgeable = Record<string, unknown> & {
    id: string;
    status: string | null;
    rejection_reason: string | null;
    place: PhotoPlace | null;
  };
  const toJudge: Judgeable[] = [];
  for (let i = 0; i < poiIds.length; i += 100) {
    const q = sb
      .from('poi_photos')
      .select(
        'id, status, rejection_reason, source, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, storage_path, attribution, place:pois(display_name, primary_type)',
      )
      .in('poi_id', poiIds.slice(i, i + 100));
    const { data } = (await (cityRows ? q : q.eq('status', 'pending'))) as {
      data: Judgeable[] | null;
    };
    toJudge.push(
      ...(data ?? []).filter(
        (r) => !cityRows || cityVerdict(r, cityRows.get(r.id)).status === 'pending',
      ),
    );
  }

  // An untagged photo has no `ai_tags`, so `initialVerdict` cannot see whether
  // it is a floor plan, a stock photo or a church — it only checks that the
  // file exists and has dimensions, and passes. Judging before tagging is
  // finished therefore does not reject too much, it rejects too LITTLE, and
  // then opens the gate on a pile the owner has to sort by hand. Say so
  // instead.
  const untagged = toJudge.filter((p) => !p.ai_tags).length;
  if (untagged > 0 && untaggedIsFatal) {
    return {
      error: 'untagged',
      message: `${untagged} photo(s) are still untagged — run Tag until it reports none left, then filter.`,
    };
  }
  // Not fatal: the ones tagging gave up on stay `pending` and reach the review
  // as themselves. A photograph nobody could describe is exactly the kind a
  // person should look at, and `initialVerdict` still rejects it if the file
  // or its dimensions are missing.

  // Grouped by reason so the verdict is written WITH its justification. A bare
  // 'rejected' made an automated call indistinguishable from the owner's own,
  // which left the automated ones unauditable — and two turned out to be wrong
  // in one session (owner 2026-08-20: "we need to add reasons").
  const byReason = new Map<string, string[]>();
  for (const row of toJudge) {
    const v = initialVerdict(row as Parameters<typeof initialVerdict>[0], {
      life: run.scope.kind === 'community',
      place: row.place,
    });
    if (v.ok) continue;
    const ids = byReason.get(v.reason) ?? [];
    ids.push(row.id);
    byReason.set(v.reason, ids);
  }

  let rejected = 0;
  const reasons: Record<string, number> = {};
  for (const [reason, ids] of byReason) {
    rejected += ids.length;
    reasons[reason] = ids.length;
    if (cityRows) {
      await writeCityVerdicts(sb, run.entity_id, ids, { status: 'rejected', reason }, run.scope);
    } else {
      await mustWrite(
        `reject ${ids.length} photo(s): ${reason}`,
        sb
          .from('poi_photos')
          .update({ status: 'rejected', rejection_reason: reason })
          .in('id', ids),
      );
    }
  }

  await saveStep(sb, run, 'filter', {
    phase: 'review',
    judged: toJudge.length,
    rejected,
    kept: toJudge.length - rejected,
    reasons,
    ...(untagged > 0 ? { judged_untagged: untagged } : {}),
  });
  await setRunStatus(sb, run, 'review');

  return {
    ok: true,
    judged: toJudge.length,
    rejected,
    kept: toJudge.length - rejected,
    ...(untagged > 0 ? { judgedUntagged: untagged } : {}),
    awaitingReview: true,
  };
}
