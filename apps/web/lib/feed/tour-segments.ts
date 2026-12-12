/**
 * Where each PLACE begins and ends inside an assembled community tour.
 *
 * The phone's community card draws its progress as one dash per place rather
 * than one continuous bar (owner 2026-08-22: "make it dotted line and each
 * represents a specific content"), so it needs the film's structure, not just
 * its URL. `tour_assemblies.ordered_clips` already carries it — every clip
 * records the `poi_id`/`poi_name` it was cut from, and its `duration_s`.
 *
 * ── The 0.5s crossfade, and how much it is actually worth ───────────────────
 *
 * Clips are joined with a 0.5s ffmpeg `xfade`, so a place does not begin at the
 * sum of the durations before it — each transition overlaps the outgoing clip
 * and pulls everything after it earlier.
 *
 * That sounds larger than it is, and the first draft of this comment claimed it
 * was: 6.5 seconds of overlap on a 14-clip tour is 14% of the runtime, but the
 * dashes are laid out as FRACTIONS and the overlap shrinks the total by the
 * same 6.5 seconds, so most of it cancels. Measured worst-case boundary error
 * from ignoring it: 3.8% of the bar at 3 clips, 1.2% at 14. A test asserting it
 * would be "visibly wrong" failed, which is how this paragraph got corrected.
 *
 * So the xfade is here because it is four lines and it is what the renderer
 * actually did — not because the bar would be broken without it.
 *
 * The formula is `scripts/ken-burns/xfade.py`'s, and that file's header is a
 * warning about copying it — a hand-copy in the render worker once produced a
 * 16.6s cut of a 45.5s tour. This is a second implementation and there is no
 * way around that (one is Python on the Mac mini, one is TypeScript on Vercel),
 * so `tour-segments.test.ts` pins these numbers against the Python module's own
 * worked example. If the render worker's xfade changes, that test should fail.
 *
 * ── What actually played (phase366.11) ───────────────────────────────────────
 *
 * The durations used to be the PLAN's, and the film is cut from whatever clip
 * is ready for each photo — Seedance wins over the planned engine, and a Ken
 * Burns clip rendered for an earlier plan keeps its length. The 3s end card
 * (`END_CARD_S`, less its 0.6s fade) was not counted at all. Every boundary
 * came out early as a fraction, so the label changed seconds after the picture
 * (owner 2026-11-21: "照片和location有延迟" — 2.4s late at the end of every
 * film, ~16s on Aberdeen's).
 *
 * The worker now writes back what it probed (`film_timeline.py`): each played
 * clip's real `duration_s`, `skipped: true` on a clip it left out, and
 * `end_card_s` on the last played clip. The end card stays inside the last
 * place's dash, so the bar still completes exactly at the end of the film.
 */

/** Must match `xfade` in `worker.py`'s tour-assembly step. See above. */
export const TOUR_XFADE_S = 0.5;

/**
 * The end card's share of the film when the row does not record it:
 * `END_CARD_S - END_CARD_FADE` in `worker.py`. Every assembly before
 * phase366.11 had one.
 */
export const TOUR_END_CARD_S = 2.4;

export interface TourSegment {
  /** The place this stretch of the film is about. */
  name: string;
  /** Where the stretch ENDS, as a fraction (0..1] of the finished film. */
  endFraction: number;
  /**
   * How far the place is from the community — "0 mi" for the community's own
   * amenities, absent when it is genuinely unknown.
   *
   * Formatted server-side by `tour-orchestrator/clip-label.ts` and stored on
   * the clip as `label_distance`; this only carries it through. It is the
   * second half of the label the render worker used to BURN into the film
   * (phase174 moved that label onto the card), so it has to travel with the
   * name that was burned beside it.
   */
  distance?: string;
  /** `community_pois.poi_id`, so a caller can resolve the place's category. */
  poiId?: string;
  /** Where the place is, when `pois` has a point for it (`segment-points.ts`). */
  lat?: number;
  lng?: number;
  /**
   * `community_pois.intent_bucket` — the place's CATEGORY, which is what the
   * community page's jump strip groups by (owner 2026-09-05: "dont say the poi
   * name, just group them by tag or category, it is too long to show all of
   * them"). Filled by `fetchVerticalVideos` from the join, or from the clip's
   * own `bucket` when the assembly recorded one. Absent when neither knows.
   */
  bucket?: string;
  /** A city film's own label for the bucket (its `signature` chapter). */
  bucketLabel?: string;
}

interface ParsedClip {
  /** Groups consecutive clips of the same place into one dash. */
  key: string;
  name: string;
  seconds: number;
  distance: string;
  poiId: string;
  /**
   * The assembly's own category for the clip. Ken Burns assemblies write it;
   * Seedance ones do not, which is why the `community_pois` join exists.
   */
  bucket: string;
  bucketLabel: string;
}

function parseClips(orderedClips: unknown): { clips: ParsedClip[]; endCard: number } {
  const none = { clips: [], endCard: 0 };
  if (!Array.isArray(orderedClips)) return none;
  const out: ParsedClip[] = [];
  let endCard = TOUR_END_CARD_S;
  for (const raw of orderedClips) {
    if (typeof raw !== 'object' || raw === null) return none;
    const c = raw as Record<string, unknown>;
    // Not in the film: the worker had no ready clip for it.
    if (c.skipped === true) continue;
    if (typeof c.end_card_s === 'number' && c.end_card_s >= 0) endCard = c.end_card_s;
    const seconds = typeof c.duration_s === 'number' ? c.duration_s : Number.NaN;
    // One unusable clip makes every boundary after it wrong, so the whole
    // film falls back to a plain bar rather than to a misleading dashed one.
    if (!Number.isFinite(seconds) || seconds <= 0) return none;
    const name = typeof c.poi_name === 'string' ? c.poi_name : '';
    const id = typeof c.poi_id === 'string' ? c.poi_id : '';
    const distance = typeof c.label_distance === 'string' ? c.label_distance : '';
    // `poi_id` groups; the name is only what we would show. A tour with
    // neither cannot be grouped, so each clip stands alone.
    const bucket = typeof c.bucket === 'string' ? c.bucket : '';
    out.push({
      // The place AND its name: a city film names some shots of a place and
      // not others (phase331), and keying on the place alone merged a named
      // shot into an unnamed neighbour and showed the neighbour's blank. A
      // community clip's name is always its place's, so nothing changes there.
      //
      // And its chapter (phase345): two shots of one place in two chapters of
      // a city film are two stretches, or the chapter boundary between them is
      // lost. A community place has one bucket, so again nothing changes.
      key: id ? `${id}|${name}|${bucket}` : name || `clip-${out.length}`,
      name,
      seconds,
      distance,
      poiId: id,
      bucket,
      bucketLabel: typeof c.bucket_label === 'string' ? c.bucket_label : '',
    });
  }
  return { clips: out, endCard };
}

/**
 * How long the finished film is, in seconds — the length every fraction in
 * this file is a share of. Null for a clip list it cannot read.
 */
export function filmSeconds(
  orderedClips: unknown,
  /** The film without its end card (phase678's body cut). */
  body = false,
  xfade = TOUR_XFADE_S,
): number | null {
  const { clips, endCard } = parseClips(orderedClips);
  if (clips.length === 0) return null;
  const cut = clips.reduce((a, c) => a + c.seconds, 0) - xfade * (clips.length - 1);
  if (cut <= 0) return null;
  return cut + (body ? 0 : endCard);
}

/**
 * Where the phone stops the BODY cut (phase678), as a fraction of it: `leadS`
 * before its end, where its music has faded. Null for a clip list it cannot
 * read.
 */
export function bodyStopAt(
  orderedClips: unknown,
  leadS: number,
  xfade = TOUR_XFADE_S,
): number | null {
  const { clips } = parseClips(orderedClips);
  if (clips.length === 0) return null;
  const cut = clips.reduce((a, c) => a + c.seconds, 0) - xfade * (clips.length - 1);
  if (cut <= leadS) return null;
  return (cut - leadS) / cut;
}

/**
 * Where the end card begins, as a fraction of the finished film, or null when
 * the clip list cannot be read (phase668). The last place's segment runs to 1
 * — the bar has no dash of its own for the card — so a caller that needs the
 * card's start (the phone's page after the film) cannot read it off the
 * segments.
 */
export function endCardStart(
  orderedClips: unknown,
  xfade = TOUR_XFADE_S,
  /** Seconds before the card to answer with — it fades in over the last shot. */
  leadS = 0,
): number | null {
  const { clips, endCard } = parseClips(orderedClips);
  if (clips.length === 0 || endCard <= 0) return null;
  const cut = clips.reduce((a, c) => a + c.seconds, 0) - xfade * (clips.length - 1);
  if (cut <= leadS) return null;
  return (cut - leadS) / (cut + endCard);
}

/**
 * One segment per PLACE, in play order.
 *
 * Returns `[]` for anything it cannot read — the card falls back to a plain
 * continuous bar, which is always correct because it needs no structure.
 */
export function tourSegments(
  orderedClips: unknown,
  xfade = TOUR_XFADE_S,
  /**
   * The film without its end card (phase678's body cut): the bar runs to the
   * last shot's end, not the card's.
   */
  body = false,
): TourSegment[] {
  const parsed = parseClips(orderedClips);
  const clips = parsed.clips;
  const endCard = body ? 0 : parsed.endCard;
  if (clips.length === 0) return [];

  const cut = clips.reduce((a, c) => a + c.seconds, 0) - xfade * (clips.length - 1);
  // A tour of clips shorter than the transitions between them is not a
  // timeline this can describe.
  if (cut <= 0) return [];
  const total = cut + endCard;

  /** `starts[k]` — when clip k begins on the finished timeline. */
  const starts: number[] = [];
  let acc = 0;
  for (let k = 0; k < clips.length; k++) {
    // biome-ignore lint/style/noNonNullAssertion: k is bounded by clips.length
    const seconds = clips[k]!.seconds;
    starts.push(k === 0 ? 0 : acc - (k - 1) * xfade);
    acc += seconds;
  }

  const segments: TourSegment[] = [];
  for (let k = 0; k < clips.length; k++) {
    // biome-ignore lint/style/noNonNullAssertion: k is bounded by clips.length
    const clip = clips[k]!;
    const next = clips[k + 1];
    if (next && next.key === clip.key) continue; // same place, keep accumulating
    // The place ends where the next one starts; the last runs to the end.
    const end = k + 1 < clips.length ? (starts[k + 1] ?? total) : total;
    segments.push({
      name: clip.name,
      endFraction: Math.min(end / total, 1),
      // Omitted rather than sent empty: the card decides whether to draw the
      // distance at all, and `''` would have it draw a divider with nothing
      // after it. Consecutive clips of one place carry the same distance, so
      // taking the last of the group is taking the place's.
      ...(clip.distance ? { distance: clip.distance } : {}),
      ...(clip.poiId ? { poiId: clip.poiId } : {}),
      ...(clip.bucket ? { bucket: clip.bucket } : {}),
      ...(clip.bucketLabel ? { bucketLabel: clip.bucketLabel } : {}),
    });
  }

  // Float drift must not leave the bar a hair short of full.
  const last = segments[segments.length - 1];
  if (last) last.endFraction = 1;
  return segments;
}
