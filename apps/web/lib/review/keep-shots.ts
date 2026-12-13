/**
 * A community film re-planned after a storyboard send-back (phase1032): the
 * shots the reviewer let stand stay exactly as they saw them, and only the
 * slots they marked are filled again. PURE.
 *
 * Until now a re-plan re-ranked the whole surroundings — removing the one shot
 * the owner named brought five new ones and took six away (Chateau Elan,
 * phase1030), so every look at a board was a look at a different film.
 */

/** What a planned shot needs here; every other field is carried as it is. */
export interface KeptShot {
  photo_id: string;
  poi_id?: string | null;
  bucket?: string | null;
  engine?: string | null;
}

export interface KeepResult<T> {
  shots: T[];
  /** Shot numbers (1-based) that hold a new photo. */
  replaced: number[];
  /** Shot numbers that were sent back and found nothing to take their place. */
  emptied: number[];
}

/**
 * `shown` in film order, minus the `rejected` photos, each rejected slot
 * filled from `fresh` (a new plan made without the rejected photos): the
 * same place first, then a place of the same kind, never a photo already in
 * the film. A slot nothing fits is left out. New shots past `maxSeedance`
 * paid clips in the whole film play as a Ken Burns push-in instead, the way
 * `asKenBurns` turns one.
 */
export function keepShots<T extends KeptShot>(
  shown: readonly T[],
  rejected: ReadonlySet<string>,
  fresh: readonly T[],
  maxSeedance: number,
): KeepResult<T> {
  const used = new Set(shown.filter((s) => !rejected.has(s.photo_id)).map((s) => s.photo_id));
  const pool = fresh.filter((s) => !rejected.has(s.photo_id) && !used.has(s.photo_id));
  const take = (test: (s: T) => boolean): T | undefined => {
    const i = pool.findIndex(test);
    if (i < 0) return undefined;
    const [s] = pool.splice(i, 1);
    if (s) used.add(s.photo_id);
    return s;
  };

  let seedance = shown.filter((s) => !rejected.has(s.photo_id) && s.engine === 'seedance').length;
  const shots: T[] = [];
  const replaced: number[] = [];
  const emptied: number[] = [];
  shown.forEach((s, i) => {
    if (!rejected.has(s.photo_id)) {
      shots.push(s);
      return;
    }
    const next =
      (s.poi_id ? take((f) => f.poi_id === s.poi_id) : undefined) ??
      (s.bucket ? take((f) => f.bucket === s.bucket) : undefined);
    if (!next) {
      emptied.push(i + 1);
      return;
    }
    let shot = next;
    if (shot.engine === 'seedance') {
      if (seedance < maxSeedance) seedance += 1;
      else
        shot = {
          ...shot,
          engine: 'kenburns',
          move: 'push_in',
          prompt: null,
          ai_generated: false,
          camera_fixed: false,
        };
    }
    shots.push(shot);
    replaced.push(shots.length);
  });
  return { shots, replaced, emptied };
}
