/**
 * A city's or a metro area's film put in the order a reviewer gave its
 * photographs (phase1410), its words as they are. PURE — a community's is
 * `lib/poi/tour-orchestrator/reorder.ts`.
 *
 * Such a film is its script (`film.ts`), so both are put in order: the plan,
 * which is what a pass renders, and the script, which is what a send-back
 * plans again from. A photograph takes its move, its engine and the name of
 * its place with it. What is the line's stays with the line: the part of the
 * film it is told in, and its number cards (`cardsOver`).
 *
 * A line whose photographs are the ones it had keeps how long each is held;
 * one that gained or lost any is timed anew as the plan times it.
 */
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { groupShots } from '@/lib/review/board-view';
import { CITY_LINE_MAX, type Order, cardsOver, isOrderOf } from '@/lib/review/order';
import { type FilmShot, type NarrationSegment, buildCityFilm } from './film';
import type { FilmScript } from './film-draft';
import { oneCardALine } from './held-cards';

/** Null when the order is not of this film, or the script is not the one it was planned from. */
export function reorderedCityFilm(
  film: {
    shots: readonly FilmShot[];
    segments: readonly NarrationSegment[];
    script: FilmScript;
  },
  order: Order,
): {
  shots: FilmShot[];
  segments: NarrationSegment[];
  script: FilmScript;
  /** Running time before the end card. */
  seconds: number;
} | null {
  const groups = groupShots(film.shots.length, film.segments);
  const board = { shots: film.shots.map((s) => ({ photoId: s.photo_id })), groups };
  if (!isOrderOf(order, board) || order.some((l) => l.photos.length > CITY_LINE_MAX)) return null;

  const { lines } = film.script;
  const plannedOf = (line: number) =>
    film.shots.slice((groups[line]?.from ?? 1) - 1, groups[line]?.to ?? 0);
  const asWritten =
    lines.length === groups.length &&
    lines.every((line, i) => {
      const planned = plannedOf(i);
      return (
        line.shots.length === planned.length &&
        line.shots.every((s, j) => planned[j]?.photo_id.startsWith(s.photo))
      );
    });
  if (!asWritten) return null;

  const planned = new Map(film.shots.map((s) => [s.photo_id, s]));
  const written = new Map(
    lines.flatMap((line, i) =>
      line.shots.map((s, j) => [plannedOf(i)[j]?.photo_id ?? s.photo, s] as const),
    ),
  );
  const shots: FilmShot[] = [];
  const segments: NarrationSegment[] = [];
  const put: FilmScript['lines'] = [];
  let at = 0;
  for (const { line: n, photos } of order) {
    const line = lines[n];
    const segment = film.segments[n];
    const had = plannedOf(n);
    const first = had[0];
    if (!line || !segment || !first) return null;
    const { on } = cardsOver(
      line.shots.map((s) => s.callout ?? null),
      photos.length,
    );
    const now = {
      ...line,
      shots: photos.flatMap((photo, i) => {
        const s = written.get(photo);
        if (!s) return [];
        const { callout: _was, ...rest } = s;
        const card = on[i];
        return [card ? { ...rest, callout: card } : rest];
      }),
    };
    const same = photos.length === had.length && had.every((s) => photos.includes(s.photo_id));
    const timed = same ? null : timedLine(now, planned);
    const startClip = shots.length;
    const startS = at;
    photos.forEach((photo, i) => {
      const shot = planned.get(photo);
      if (!shot) return;
      const { callout: _card, bucket_label: _label, ...rest } = shot;
      const seconds = timed?.[i] ?? shot.duration_s;
      const card = on[i];
      shots.push({
        ...rest,
        bucket: first.bucket,
        ...(first.bucket_label ? { bucket_label: first.bucket_label } : {}),
        duration_s: seconds,
        sort_order: shots.length,
        ...(card ? { callout: card } : {}),
      });
      at += seconds;
    });
    put.push(now);
    segments.push({
      ...segment,
      index: segments.length,
      startClip,
      endClip: shots.length - 1,
      startS,
      endS: at,
    });
  }
  return {
    // A film whose lines have one card each has them made again over the photographs as they now stand.
    shots: film.script.cards === 'line' ? oneCardALine(shots, segments) : shots,
    segments,
    script: { ...film.script, lines: put },
    seconds: at - TOUR_XFADE_S * Math.max(0, shots.length - 1),
  };
}

/** How long each photograph of one line is held, as the plan of a film of that line alone has it. */
function timedLine(
  line: FilmScript['lines'][number],
  planned: ReadonlyMap<string, FilmShot>,
): number[] {
  const own = [...planned.values()].filter((p) =>
    line.shots.some((s) => p.photo_id.startsWith(s.photo)),
  );
  const isClip = (photo: string) =>
    own.some((p) => p.photo_id.startsWith(photo) && p.engine === 'seedance');
  return buildCityFilm({
    profile: {
      film: {
        lines: [
          // The engine each has now, whatever the script asked for before it was looked at.
          { ...line, shots: line.shots.map((s) => ({ ...s, seedance: isClip(s.photo) })) },
        ],
      },
    },
    photos: own.map((p) => ({
      id: p.photo_id,
      poiId: p.poi_id,
      poiName: p.poi_name,
      bucket: p.bucket,
      width: null,
      height: null,
      seedanceReady: false,
    })),
  }).shots.map((s) => s.duration_s);
}
