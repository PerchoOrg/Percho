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

export interface GrowResult<T> {
  shots: T[];
  /** Shot numbers (1-based, in the grown film) of the shots added. */
  added: number[];
}

/**
 * A film grown with new places (phase1069.7), its shots kept as they are.
 * PURE.
 *
 * Owner 2026-12-20, on re-plans that took more out than they put in: 「我的
 * 预期是大部分tour新增好的素材 而不是减少很多」. `film` is the film as it
 * stands (after `keepShots`); `fresh` is a plan made over every nearby place
 * with a strong picture. Each place of `fresh` the film does not show comes in
 * whole (the community's own, as far as it fits) — its shots together, where
 * the film already shows that kind of place, else where `fresh` puts that
 * kind, never inside the community's opening act — the places that are not
 * shops first, then shops, one at least and no more than half as many, while
 * the film stays within `maxSeconds`. Nothing of the film moves but to make room.
 */
export function growShots<T extends KeptShot & { duration_s: number }>(
  film: readonly T[],
  fresh: readonly T[],
  maxSeconds: number,
  xfade: number,
  isShop: (bucket: string) => boolean,
  /** Which place comes first — the nearest, from the plan. Fresh's order when absent. */
  rank?: (poiId: string) => number,
  /**
   * Only these photos come in (phase1069.8 — the photos rejected before and
   * usable now). A place the film shows may then take more of its own,
   * placed after its last shot; a shop is then a place like any other, so
   * long as the film keeps no more shops than other places.
   */
  only?: (photoId: string) => boolean,
): GrowResult<T> {
  const seconds = (list: readonly T[]) =>
    list.reduce((sum, s) => sum + s.duration_s, 0) - xfade * Math.max(0, list.length - 1);
  const shown = new Set(film.map((s) => s.poi_id).filter(Boolean));
  const used = new Set(film.map((s) => s.photo_id));
  // An added shot plays as long as the film's own do: a plan made over every
  // place gives each of them a moment, not a shot.
  const lengths = film.map((s) => s.duration_s).sort((a, b) => a - b);
  const typical = lengths[Math.floor(lengths.length / 2)] ?? 0;
  const places = new Map<string, T[]>();
  for (const s of fresh) {
    if (!s.poi_id || used.has(s.photo_id)) continue;
    if (only ? !only(s.photo_id) : shown.has(s.poi_id)) continue;
    const shot = s.duration_s < typical ? { ...s, duration_s: typical } : s;
    places.set(s.poi_id, [...(places.get(s.poi_id) ?? []), shot]);
  }
  const bucketOf = (shots: readonly T[]) => shots[0]?.bucket ?? 'other';
  const order = [...new Set(fresh.map((s) => s.bucket ?? 'other'))];
  const ranked = [...places.entries()]
    .map(([id, shots], i) => ({ shots, at: rank ? rank(id) : i }))
    .sort((a, b) => a.at - b.at)
    .map((p) => p.shots);
  const isShown = (p: readonly T[]) => shown.has(p[0]?.poi_id ?? '');
  const queue = [
    // More of what the film shows first, then new places.
    ...ranked.filter((p) => isShown(p)),
    ...ranked.filter((p) => !isShown(p) && !isShop(bucketOf(p))),
    ...ranked.filter((p) => !isShown(p) && isShop(bucketOf(p))),
  ];
  let shots = [...film];
  const added = new Set<T>();
  let others = 0;
  let shops = 0;
  // The film's own places of each sort, for `only`'s rule on shops.
  const placesOf = (shop: boolean) =>
    new Set(
      shots
        .filter((s) => s.bucket !== 'amenities' && isShop(s.bucket ?? 'other') === shop)
        .map((s) => s.poi_id),
    ).size;
  for (const whole of queue) {
    const bucket = bucketOf(whole);
    // The community's own place comes as far as it fits, not whole or not at
    // all (phase1204): Silverton's film had no shot of Silverton, and its
    // entrance, pool and playground were left out for one second over.
    const place = [...whole];
    if (bucket === 'amenities')
      while (place.length > 0 && seconds([...shots, ...place]) > maxSeconds) place.pop();
    if (place.length === 0) continue;
    const shop = isShop(bucket);
    const more = isShown(place);
    if (shop && !more) {
      if (
        only ? placesOf(true) + 1 > placesOf(false) : shops >= Math.max(1, Math.floor(others / 2))
      )
        continue;
    }
    if (seconds([...shots, ...place]) > maxSeconds) continue;
    // After the film's last shot of this kind; else after the last shot of a
    // kind `fresh` plays before it; else right after the opening act.
    const lastOf = (test: (b: string) => boolean) =>
      shots.reduce((at, s, i) => (test(s.bucket ?? 'other') ? i : at), -1);
    const openingEnd = (() => {
      let i = 0;
      while (i < shots.length && shots[i]?.bucket === 'amenities') i++;
      return i - 1;
    })();
    // More of a place the film shows plays right after it.
    // The community's own places play in its opening act, not after a closing shot.
    let at = more
      ? bucket === 'amenities'
        ? openingEnd
        : shots.reduce((last, s, i) => (s.poi_id === place[0]?.poi_id ? i : last), -1)
      : lastOf((b) => b === bucket);
    if (at < 0) {
      const before = new Set(order.slice(0, order.indexOf(bucket)));
      at = lastOf((b) => before.has(b) && b !== 'amenities');
    }
    at = Math.max(at, openingEnd);
    shots = [...shots.slice(0, at + 1), ...place, ...shots.slice(at + 1)];
    for (const s of place) added.add(s);
    if (more) continue;
    if (shop) shops += 1;
    else others += 1;
  }
  return {
    shots,
    added: shots.flatMap((s, i) => (added.has(s) ? [i + 1] : [])),
  };
}
