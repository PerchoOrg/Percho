/**
 * A city film's script after a storyboard send-back (phase1032): each shot a
 * reviewer marked takes another photo of the SAME place, so the line, its
 * card and every other shot stay as they were seen. PURE.
 *
 * A city film is its script (`lib/cities/film.ts`): every line names its
 * photos. Until now a rejected photo made the plan throw until somebody wrote
 * the line again by hand.
 */

export interface SwapShot {
  /** A `poi_photos` id or its first eight characters. */
  photo: string;
  move?: string;
  seedance?: boolean;
}

export interface SwapLine<S extends SwapShot = SwapShot> {
  say: string;
  shots: S[];
}

/** What the swap needs of a photo in the city's pool (`PoolPhoto`). */
export interface SwapCandidate {
  id: string;
  poiId: string;
  usable: boolean;
  rejected?: string;
  scene?: string;
  sceneRank?: number;
  score: number;
}

export interface SwapResult<L> {
  lines: L[];
  /** `old → new` per swapped shot, full ids. */
  swapped: Array<{ from: string; to: string }>;
  /** Marked shots dropped because their line keeps another shot. */
  dropped: string[];
  /** Marked shots left in: the place has no other photo and it is the line's only shot. */
  held: string[];
}

const refersTo = (ref: string, id: string) => id === ref || id.startsWith(ref);

/**
 * Swap every shot whose photo is in `rejected` (full ids) for the best usable
 * photo of the same place not already in the film, a different scene first.
 * The new shot keeps its label, weight and card; its move and Seedance ask
 * belonged to the old picture and are dropped. When the place has nothing
 * else the shot leaves its line, unless it is the line's only one (`held`).
 */
export function swapCityPhotos<S extends SwapShot, L extends SwapLine<S>>(
  lines: readonly L[],
  rejected: ReadonlySet<string>,
  pool: readonly SwapCandidate[],
): SwapResult<L> {
  const full = (ref: string) => pool.find((p) => refersTo(ref, p.id));
  const inFilm = new Set(lines.flatMap((l) => l.shots.map((s) => full(s.photo)?.id ?? s.photo)));
  const swapped: SwapResult<L>['swapped'] = [];
  const dropped: string[] = [];
  const held: string[] = [];

  const out = lines.map((line) => {
    const shots: S[] = [];
    for (const shot of line.shots) {
      const old = full(shot.photo);
      const id = old?.id ?? shot.photo;
      if (!rejected.has(id)) {
        shots.push(shot);
        continue;
      }
      const next = pool
        .filter(
          (p) =>
            p.usable &&
            !p.rejected &&
            !rejected.has(p.id) &&
            !inFilm.has(p.id) &&
            old !== undefined &&
            p.poiId === old.poiId,
        )
        .sort(
          (a, b) =>
            Number(a.scene !== undefined && a.scene === old?.scene) -
              Number(b.scene !== undefined && b.scene === old?.scene) ||
            (a.sceneRank ?? 9) - (b.sceneRank ?? 9) ||
            b.score - a.score,
        )[0];
      if (next) {
        const { move: _move, seedance: _seedance, ...rest } = shot;
        shots.push({ ...rest, photo: next.id } as S);
        inFilm.add(next.id);
        swapped.push({ from: id, to: next.id });
      } else if (line.shots.length > 1) {
        dropped.push(id);
      } else {
        shots.push(shot);
        held.push(id);
      }
    }
    // A line whose every shot was dropped keeps the first (the place had nothing).
    if (shots.length === 0 && line.shots[0]) {
      const first = line.shots[0];
      shots.push(first);
      const firstId = full(first.photo)?.id ?? first.photo;
      dropped.splice(dropped.indexOf(firstId), 1);
      held.push(firstId);
    }
    return { ...line, shots };
  });
  return { lines: out, swapped, dropped, held };
}

/**
 * The script without the photos `refused` since it was written, and without
 * the ones `markedAmong` finds among those it then shows (phase1287:
 * Homes.com's corner mark), each swapped as a send-back's is. A photo swapped
 * in is looked at in its turn: Cartersville's first replacement carried the
 * mark itself, and so did the school Holly Springs was given in the place of a
 * refused photo, swapped in after the look (phase1570).
 */
export async function swapMarked<S extends SwapShot, L extends SwapLine<S>>(
  lines: readonly L[],
  pool: readonly SwapCandidate[],
  markedAmong: (ids: string[]) => Promise<string[]>,
  refused: ReadonlySet<string> = new Set(),
): Promise<SwapResult<L> & { marked: string[] }> {
  const marked: string[] = [];
  const gone = new Set(refused);
  const looked = new Set<string>();
  const out = swapCityPhotos<S, L>(lines, gone, pool);
  for (;;) {
    const shown = pool.filter(
      (p) =>
        !looked.has(p.id) && out.lines.some((l) => l.shots.some((s) => refersTo(s.photo, p.id))),
    );
    for (const p of shown) looked.add(p.id);
    const found = shown.length > 0 ? await markedAmong(shown.map((p) => p.id)) : [];
    if (found.length === 0) return { ...out, marked };
    marked.push(...found);
    for (const id of found) gone.add(id);
    const next = swapCityPhotos<S, L>(out.lines, gone, pool);
    out.lines = next.lines;
    out.swapped.push(...next.swapped);
    out.dropped.push(...next.dropped);
    out.held = next.held;
  }
}
