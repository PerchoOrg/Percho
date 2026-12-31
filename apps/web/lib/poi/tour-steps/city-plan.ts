/**
 * The city half of the `plan` step (phase326): read the film's script — the
 * draft its run keeps, or the city's row for a run from before drafts
 * (phase1308, `city-draft.ts`) — and the photos it names, and hand both to
 * `lib/cities/film.ts`, which is pure and does the cutting.
 *
 * Nothing of the community plan runs for a city. That plan CHOOSES photos —
 * budgets, curator, scheduler — and a city film's photos are chosen by whoever
 * wrote each line of its script.
 *
 * What it shares with the community plan is the meaning of `approved`: in the
 * current cut. For a city that verdict is the city's own (`city_poi_photos`,
 * phase343), so the review page and the film cannot disagree.
 */
import {
  type CityFilm,
  type FilmPhoto,
  type FilmShot,
  buildCityFilm,
  onlyMadeSeedance,
} from '@/lib/cities/film';
import { pipelineWrote } from '@/lib/cities/film-draft';
import { directCityFilm } from '@/lib/cities/motion';
import {
  type PoolPhoto,
  describesPeople,
  readCityPhotoPool,
  streetWithPassersBy,
} from '@/lib/cities/photo-pool';
import { type Verdict, approvalChanges, cityVerdict } from '@/lib/cities/photo-verdict';
import { readCityVerdictRows, writeCityVerdicts } from '@/lib/cities/photo-verdict-store';
import { swapMarked } from '@/lib/review/city-swap';
import { readAllPages } from '@/lib/supabase/paginate';
import { judgedAsPicture } from '../picture-rule';
import { STAMP_REFUSAL, refuseStamped, stampedOf } from '../stamped-photos';
import {
  CURATOR_READS_FROM,
  CURATOR_VERSION,
  type CuratorPhoto,
  curateBatch,
} from '../tour-orchestrator/curator';
import { voiceForCommunity } from '../tour-orchestrator/narration';
import { PLACE_PICTURES } from '../tour-orchestrator/told-script';
import { type PhotoAnnotation, type PhotoMeta, annotationSchema } from '../tour-orchestrator/types';
import { readScript, storeScript } from './city-draft';
import { STRONG } from './city-script';
import { cityTablesOf } from './scope';
import { type RunRow, type TourDb, mustWrite } from './shared';
import { showsPeople } from './shots';

/**
 * A film's lines without the shots whose photos show people, where the line
 * keeps another shot (phase1022.3). The script chooses photos by the tagger's
 * words; the Curator first LOOKS at them here, in `plan` — Flowery Branch's
 * Falcons patio ("Patio seating overlooking a large practice field") had a man
 * sitting in it, and Acworth's school line carried its cheerleaders. Owner on
 * the board: 「第六张图有人 … 不行」. A line whose only photo shows people
 * keeps it and is named in `held`. PURE.
 */
export function withoutPeople<L extends { say: string; shots: ReadonlyArray<{ photo: string }> }>(
  lines: readonly L[],
  people: (photo: string) => boolean,
): { lines: L[]; dropped: string[]; held: string[] } {
  const dropped: string[] = [];
  const held: string[] = [];
  const out = lines.map((line, i) => {
    const kept = line.shots.filter((sh) => !people(sh.photo));
    if (kept.length === line.shots.length) return line;
    if (kept.length === 0) {
      held.push(`line ${i + 1} ("${line.say.slice(0, 40)}…") has only photos with people`);
      return line;
    }
    dropped.push(...line.shots.filter((sh) => people(sh.photo)).map((sh) => sh.photo));
    return { ...line, shots: kept };
  });
  return { lines: out, dropped, held };
}

/**
 * A photograph taken out of a line, and another good one of the same place in
 * its stead, card and all (phase1436): Woodstock's amphitheater lost one with
 * people in it and held the other nine seconds with five more in the library.
 * Of a scene the film does not show, before one it does; none where the place
 * has no good one left, and the line plays what it has. PURE.
 */
export function refilled<
  L extends { shots: ReadonlyArray<{ photo: string }> },
  P extends { id: string; poiId: string; usable: boolean; score: number; scene?: string },
>(
  /** The lines as they were, and without what was taken out. */
  was: readonly L[],
  now: readonly L[],
  pool: readonly P[],
  /** Photos already tried: never again. */
  gone: ReadonlySet<string>,
): { lines: L[]; put: string[] } {
  const find = (photo: string) => pool.find((p) => p.id.startsWith(photo));
  const shown = now.flatMap((l) => l.shots.flatMap((s) => find(s.photo) ?? []));
  const put: string[] = [];
  const lines = was.map((line, i) => {
    const kept = new Set(now[i]?.shots.map((s) => s.photo));
    const shots = line.shots.flatMap((s) => {
      if (kept.has(s.photo)) return [s];
      const place = find(s.photo)?.poiId;
      const good = pool.filter(
        (p) =>
          p.poiId === place &&
          p.usable &&
          p.score >= STRONG &&
          ![...gone].some((g) => p.id.startsWith(g)) &&
          !shown.some((x) => x.id === p.id),
      );
      const scenes = new Set(shown.map((x) => x.scene));
      const best = (of: readonly P[]) => [...of].sort((a, b) => b.score - a.score)[0];
      const next = best(good.filter((p) => !p.scene || !scenes.has(p.scene))) ?? best(good);
      if (!next || shown.filter((x) => x.poiId === place).length >= PLACE_PICTURES) return [];
      shown.push(next);
      put.push(next.id.slice(0, 8));
      return [{ ...s, photo: next.id }];
    });
    return { ...line, shots };
  });
  return { lines, put };
}

export interface CityPlan {
  shots: CityFilm['shots'];
  /** The places the film visits, in film order. */
  cutPoiIds: string[];
  seconds: number;
  /** Photos newly approved for this city, and approvals withdrawn. */
  approved: number;
  unapproved: number;
  narration: {
    ok: true;
    voice: string;
    segments: CityFilm['segments'];
    sections: [];
    angles: [];
    warnings: string[];
    error?: undefined;
  };
}

export async function planCityFilm(sb: TourDb, run: RunRow): Promise<CityPlan> {
  // A city's tables, or an area's own (phase1303): the film is cut the same way.
  const of = cityTablesOf(run.scope);
  // The run's draft, or the row for a run from before drafts and a profile
  // written by hand (phase1308). What `plan` changes in the script below is
  // stored where the script was read from — never on the row of a draft.
  const script = await readScript(sb, run);
  if (!script) {
    throw new Error(
      'this city has no film script — run the script step, or write its profile with scripts/admin/upsert-city-profile.ts, then plan again',
    );
  }
  const city = { name: script.name };
  let profile = { film: script.film };
  // A script the pipeline wrote is mended here; one written by hand is told.
  const written = pipelineWrote(run.step_results);

  // Every photo behind a place linked to the city. Rejected ones stay in the
  // list, flagged, so a script that names one is told why it cannot have it.
  const { data: links } = (await sb
    .from(of.pois)
    .select('poi_id, intent_bucket, pois!inner(display_name)')
    .eq(of.id, run.entity_id)
    .neq('status', 'rejected')) as {
    data: Array<{
      poi_id: string;
      intent_bucket: string | null;
      pois: { display_name: string | null } | null;
    }> | null;
  };
  const placeById = new Map((links ?? []).map((l) => [l.poi_id, l]));
  const poiIds = [...placeById.keys()];

  type PhotoRow = {
    id: string;
    poi_id: string;
    width_px: number | null;
    height_px: number | null;
    status: string | null;
    rejection_reason: string | null;
  };
  const rows: PhotoRow[] = [];
  // Chunked for the URL, paged for PostgREST's 1,000-row cap: a city's places
  // hold ten photos each from Google and up to eighty from an ingested page.
  for (let i = 0; i < poiIds.length; i += 100) {
    const chunk = poiIds.slice(i, i + 100);
    rows.push(
      ...(await readAllPages<PhotoRow>((from, to) =>
        sb
          .from('poi_photos')
          .select('id, poi_id, width_px, height_px, status, rejection_reason')
          .in('poi_id', chunk)
          .order('id')
          .range(from, to),
      )),
    );
  }

  // Only the photos the script names can have a clip worth knowing about.
  const refs = profile.film.lines.flatMap((l) => l.shots.map((s) => s.photo));
  const named = rows.filter((r) => refs.some((ref) => r.id === ref || r.id.startsWith(ref)));
  const { data: ready } = (await sb
    .from('photo_clips')
    .select('photo_id')
    .in(
      'photo_id',
      named.map((r) => r.id),
    )
    .eq('engine', 'seedance')
    .eq('status', 'ready')) as { data: Array<{ photo_id: string }> | null };
  const seedanceReady = new Set((ready ?? []).map((r) => r.photo_id));

  const verdictRows = await readCityVerdictRows(sb, run.entity_id, run.scope);
  const verdictOf = (r: PhotoRow) => cityVerdict(r, verdictRows.get(r.id));

  // An area's film shows no people and nothing taken too near (`area-picture.ts`): what its
  // pool will not offer is not put in a refused photograph's place either, and one the script
  // holds from before the rule gives way like a refused one.
  const notAnAreas = new Map<string, string>();
  if (run.scope.kind === 'area') {
    for (const p of await readCityPhotoPool(sb, run.entity_id, city.name, {}, run.scope))
      if (!p.usable && p.why && /an area’s film/.test(p.why)) notAnAreas.set(p.id, p.why);
  }

  const photos: FilmPhoto[] = rows.map((r) => ({
    id: r.id,
    poiId: r.poi_id,
    poiName: placeById.get(r.poi_id)?.pois?.display_name ?? city.name,
    bucket: placeById.get(r.poi_id)?.intent_bucket ?? 'other',
    width: r.width_px,
    height: r.height_px,
    seedanceReady: seedanceReady.has(r.id),
    rejected: (() => {
      const v = verdictOf(r);
      if (v.status !== 'rejected') return notAnAreas.get(r.id);
      return `${v.everywhere ? 'rejected everywhere' : 'rejected for this city'}${v.reason ? ` (${v.reason})` : ''}`;
    })(),
  }));

  // What gives way to the best other photo of its place, stored in the script so
  // the board, the cut and the next plan agree: one rejected since the script
  // was written (a board's "Not this place", phase1049; a hand-written script is
  // still told), and one with Homes.com's mark in its corner, a competitor's
  // (owner 2026-12-17: 「如果是不要用 有竞争关系」), which is refused everywhere. A
  // community's plan has looked since phase1060; until phase1287 this did not,
  // and twenty-two were on show in sixteen cities' films.
  const mend = async (lines: typeof profile.film.lines, refused: ReadonlySet<string>) => {
    const out = await mended(sb, run, city.name, lines, rows, refused);
    for (const p of photos)
      if (out.marked.includes(p.id)) p.rejected = `rejected everywhere (${STAMP_REFUSAL})`;
    return out;
  };
  const rejected = written ? photos.filter((p) => p.rejected).map((p) => p.id) : [];
  const swaps = await mend(profile.film.lines, new Set(rejected));
  if (swaps.swapped.length + swaps.dropped.length > 0) {
    profile = { film: { ...profile.film, lines: swaps.lines } };
    await storeScript(sb, run, script.from, profile.film);
  }

  // No new Seedance clip is bought for a script the pipeline wrote (phase1430).
  if (written) {
    profile = { film: { ...profile.film, lines: onlyMadeSeedance(profile.film.lines, photos) } };
  }

  let film = buildCityFilm({ profile, photos });
  const competitors = (ids: readonly string[]) =>
    ids.map((id) => `${id.slice(0, 8)} is a competitor's photo — refused, not shown`);
  film.warnings.push(
    ...competitors(swaps.marked),
    ...swaps.swapped.map(
      ({ from, to }) =>
        `${from.slice(0, 8)} is refused — plays ${to.slice(0, 8)} of the same place`,
    ),
    ...swaps.dropped.map(
      (id) => `${id.slice(0, 8)} is refused — left out, nothing of the place to play`,
    ),
  );
  if (film.problems.length > 0) {
    // Owner 2026-11-15: "最好是全部都有对应的照片". A line without its photo is
    // fixed in the script or in the photo table, never by planning around it.
    throw new Error(
      `the script cannot be cut as written — ${film.problems.length} line(s) lack their photo:\n  ${film.problems.join('\n  ')}`,
    );
  }

  // Direct it: engine and move per shot, by the code that directs a community
  // tour, and a Seedance prompt for the shots the script spends one on.
  let looked = await readShots(sb, film.shots);

  // A shot whose photo the Curator now sees people in leaves a script the
  // pipeline wrote (phase1022.3), and another of its place takes its turn
  // (phase1436), looked at in the same way; the film is stored so, and the
  // owner's board and the cut agree. A passer-by on a street stays (phase872).
  if (written) {
    const gone = new Set<string>();
    const said: string[] = [];
    let pool: PoolPhoto[] | undefined;
    for (;;) {
      const { annotations, metas, judged } = looked;
      const withPeople = new Set(
        film.shots
          .filter((s) => {
            const a = annotations.get(s.photo_id);
            const d = metas.get(s.photo_id)?.description ?? '';
            return (
              !judged.has(s.photo_id) &&
              (showsPeople(a, { description: d }) || describesPeople(d)) &&
              !streetWithPassersBy(d, a)
            );
          })
          .map((s) => s.photo_id),
      );
      const trimmed = withoutPeople(profile.film.lines, (photo) =>
        [...withPeople].some((id) => id.startsWith(photo)),
      );
      if (trimmed.dropped.length === 0) {
        said.push(...trimmed.held);
        break;
      }
      for (const photo of trimmed.dropped) gone.add(photo);
      pool ??= await readCityPhotoPool(sb, run.entity_id, city.name, {}, run.scope);
      const { lines, put } = refilled(profile.film.lines, trimmed.lines, pool, gone);
      const { lines: clean, marked } = await mend(lines, new Set());
      for (const id of marked) gone.add(id);
      said.push(...competitors(marked));
      profile = { film: { ...profile.film, lines: onlyMadeSeedance(clean, photos) } };
      await storeScript(sb, run, script.from, profile.film);
      film = buildCityFilm({ profile, photos });
      said.push(
        `left out ${trimmed.dropped.map((id) => id.slice(0, 8)).join(', ')}: people in the picture${put.length ? ` — ${put.join(', ')} of the same place instead` : ''}`,
      );
      looked = await readShots(sb, film.shots);
    }
    film.warnings.push(...said);
  }
  const { annotations, metas } = looked;
  let directed = directCityFilm({ shots: film.shots, annotations, metas, seedanceReady });
  // A script the pipeline wrote (phase849) asks for Seedance from a photo's
  // description; the Curator has now looked at the photo itself. A shot it
  // finds Seedance cannot do plays on the free engines instead — the guard
  // stands, the request is dropped. A hand-written script is still told.
  const refused = directed.problems.flatMap(
    (p) => /^photo ([0-9a-f]{8}) cannot be a Seedance shot/.exec(p)?.[1] ?? [],
  );
  if (refused.length > 0 && refused.length === directed.problems.length && written) {
    const plain = {
      film: {
        ...profile.film,
        lines: profile.film.lines.map((line) => ({
          ...line,
          shots: line.shots.map((shot) =>
            refused.some((ref) => shot.photo.startsWith(ref)) ? { ...shot, seedance: false } : shot,
          ),
        })),
      },
    };
    film = buildCityFilm({ profile: plain, photos });
    film.warnings.push(
      `${refused.length} shot(s) the script marked for Seedance play on the free engines: ${directed.problems.join('; ')}`,
    );
    directed = directCityFilm({ shots: film.shots, annotations, metas, seedanceReady });
  }
  if (directed.problems.length > 0) {
    throw new Error(
      `the script cannot be directed as written:\n  ${directed.problems.join('\n  ')}`,
    );
  }
  film.shots = directed.shots;
  film.warnings.push(...directed.warnings);

  // `approved` = in this city's cut, exactly as a community plan stamps its
  // own — but on the city's row, never the shared photo.
  const current = new Map<string, Verdict>(
    [...verdictRows].map(([id, row]) => [id, row.status === 'approved' ? 'approved' : 'pending']),
  );
  const { approve, unapprove } = approvalChanges(
    current,
    new Set(film.shots.map((s) => s.photo_id)),
  );
  await writeCityVerdicts(sb, run.entity_id, approve, { status: 'approved' }, run.scope);
  await writeCityVerdicts(sb, run.entity_id, unapprove, { status: 'pending' }, run.scope);

  return {
    shots: film.shots,
    cutPoiIds: [...new Set(film.shots.map((s) => s.poi_id))],
    seconds: film.seconds,
    approved: approve.length,
    unapproved: unapprove.length,
    narration: {
      ok: true,
      voice: voiceForCommunity(run.entity_id),
      segments: film.segments,
      sections: [],
      angles: [],
      warnings: film.warnings,
    },
  };
}

/**
 * The script's lines without the photos `refused` and without any carrying a
 * competitor's mark (`swapMarked`), which is refused for good.
 */
async function mended<L extends { shots: Array<{ photo: string }> } & { say: string }>(
  sb: TourDb,
  run: RunRow,
  cityName: string,
  lines: L[],
  rows: ReadonlyArray<{ id: string }>,
  refused: ReadonlySet<string>,
) {
  const markedAmong = (ids: string[]) => stampedOf(sb, ids);
  const shown = rows
    .map((r) => r.id)
    .filter((id) => lines.some((l) => l.shots.some((s) => id.startsWith(s.photo))));
  if (!shown.some((id) => refused.has(id)) && (await markedAmong(shown)).length === 0)
    return { lines, swapped: [], dropped: [], held: [], marked: [] };
  const pool = await readCityPhotoPool(sb, run.entity_id, cityName, undefined, run.scope);
  const out = await swapMarked<L['shots'][number], L>(lines, pool, markedAmong, refused);
  await refuseStamped(sb, out.marked);
  return out;
}

/** The Curator sends ~230 tokens a photo back; this keeps a batch well inside its limit. */
const CURATOR_BATCH = 16;

/**
 * The Curator's annotation and the pixel facts for each of the film's photos.
 *
 * Annotations are cached on the photo (`poi_photos.curator_tags`), as they are
 * for a community tour: a photo is uploaded to the model once, ever. A photo
 * the Curator returns nothing for is simply absent — `directCityFilm` gives it
 * a plain move and says so.
 */
async function readShots(
  sb: TourDb,
  shots: readonly FilmShot[],
): Promise<{
  annotations: Map<string, PhotoAnnotation>;
  metas: Map<string, PhotoMeta>;
  /** Photos the tagger judged as pictures, people and all (`picture-rule.ts`). */
  judged: Set<string>;
}> {
  const annotations = new Map<string, PhotoAnnotation>();
  const metas = new Map<string, PhotoMeta>();
  const judged = new Set<string>();
  if (shots.length === 0) return { annotations, metas, judged };

  const { data: rows } = (await sb
    .from('poi_photos')
    .select('id, storage_path, width_px, height_px, ai_tags, curator_tags, curator_version')
    .in(
      'id',
      shots.map((s) => s.photo_id),
    )) as {
    data: Array<{
      id: string;
      storage_path: string | null;
      width_px: number | null;
      height_px: number | null;
      ai_tags: { description?: string } | null;
      curator_tags: Record<string, unknown> | null;
      curator_version: number | null;
    }> | null;
  };
  const rowById = new Map((rows ?? []).map((r) => [r.id, r]));
  for (const r of rows ?? []) if (judgedAsPicture(r.ai_tags)) judged.add(r.id);

  const uncached: CuratorPhoto[] = [];
  for (const shot of shots) {
    const row = rowById.get(shot.photo_id);
    const width = row?.width_px ?? 0;
    const height = row?.height_px ?? 0;
    if (!row || width <= 0 || height <= 0) continue;
    metas.set(row.id, {
      photo_id: row.id,
      poi_id: shot.poi_id,
      poi_name: shot.poi_name,
      bucket: shot.bucket,
      width_px: width,
      height_px: height,
      description: row.ai_tags?.description ?? '',
    });
    const cached =
      (row.curator_version ?? 0) >= CURATOR_READS_FROM && row.curator_tags
        ? annotationSchema.safeParse(row.curator_tags)
        : null;
    if (cached?.success) {
      annotations.set(row.id, cached.data);
      continue;
    }
    if (!row.storage_path) continue;
    // The ORIGINAL file, as on the community side: enhancement changes the
    // light, and the Curator judges time of day from the light.
    const { data: blob } = await sb.storage.from('listing-photos').download(row.storage_path);
    if (!blob) continue;
    uncached.push({
      photo_id: row.id,
      poi_name: shot.poi_name,
      bucket: shot.bucket,
      width_px: width,
      height_px: height,
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mime_type: 'image/jpeg',
    });
  }

  for (let i = 0; i < uncached.length; i += CURATOR_BATCH) {
    const { annotations: fresh } = await curateBatch(uncached.slice(i, i + CURATOR_BATCH));
    for (const annotation of fresh) {
      annotations.set(annotation.photo_id, annotation);
      // Losing this silently means paying the Curator again on every plan.
      await mustWrite(
        `cache curator_tags(${annotation.photo_id})`,
        sb
          .from('poi_photos')
          .update({
            curator_tags: annotation,
            curator_version: CURATOR_VERSION,
            curated_at: new Date().toISOString(),
          })
          .eq('id', annotation.photo_id),
      );
    }
  }
  return { annotations, metas, judged };
}
