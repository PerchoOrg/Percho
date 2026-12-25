/**
 * Which Cloudflare Stream assets are still doing work, and which are landfill.
 *
 * Every re-run of a tour uploads a fresh cut per surface and leaves the
 * previous one on Stream. Nothing has ever deleted them: on 2026-08-23 the
 * account held 282 videos / 158.5 min, of which 49 were referenced by a video
 * row and 233 were not — 83% of the storage bill for cuts nobody can reach
 * (owner: "they are consuming my resources, can we have some way to clean up").
 *
 * Deliberately NOT in scope: `listing_photo_clips`. Clips are keyed by
 * (photo, surface, render_key) and shared across runs — that is what makes a
 * re-run reuse paid Seedance renders instead of re-billing them. 323 clips,
 * zero duplicate keys, $0.85 recorded. Deleting them would cost money, not
 * save it.
 *
 * Pure — the caller supplies the Stream listing and every uid the database
 * still points at, so this can be tested without either service.
 */

export type StreamAsset = {
  uid: string;
  /** ISO timestamp from Cloudflare. */
  created: string;
  /** Seconds; Cloudflare reports null while a video is still processing. */
  duration: number | null;
  state: string;
  /**
   * The render worker made this video — `madeByPipeline(meta)`. Absent or
   * false: it may be something a person uploaded, and is never deletable here.
   */
  madeByPipeline?: boolean;
};

/**
 * The `scope` the render worker stamps on every video it uploads (`cf_upload`
 * in worker.py): a film it assembled or a bucket video it rendered.
 */
const PIPELINE_SCOPES = new Set([
  'community_tour_assemble',
  'city_tour_assemble',
  'listing_tour_assemble',
  'intent_bucket',
  'community_intent_bucket',
  'listing_intent_bucket',
]);

/**
 * Did Percho's own pipeline make this video? PURE.
 *
 * Owner 2026-12-03 (phase616): 「所有我 用户或者agents上传的video和照片永远不能删
 * 除非他们明确说要删」. A video with no row pointing at it is not thereby
 * landfill — it can be an agent's footage or a buyer's contribution whose
 * table this panel was never taught about (two were missing until today). So
 * "nothing points at it" is no longer enough to offer a video for deletion:
 * it must carry the worker's own stamp. A direct upload never does.
 */
export function madeByPipeline(meta: Record<string, unknown> | null | undefined): boolean {
  return typeof meta?.scope === 'string' && PIPELINE_SCOPES.has(meta.scope);
}

/**
 * Where a uid is referenced. `live` means something a viewer can still reach;
 * `superseded` means only a tour assembly row that is no longer the current
 * cut for its (listing, surface).
 */
export type RefKind = 'live' | 'superseded';

export type OrphanClass = 'live' | 'superseded' | 'unreferenced';

export type ClassifiedAsset = StreamAsset & {
  klass: OrphanClass;
  minutes: number;
};

export type OrphanReport = {
  assets: ClassifiedAsset[];
  buckets: Record<OrphanClass, { count: number; minutes: number; usdPerMonth: number }>;
  /** Everything safe to delete: not live, old enough, and made by the pipeline. */
  deletable: ClassifiedAsset[];
};

/** Cloudflare Stream storage: $5 per 1000 minutes stored per month. */
const USD_PER_MINUTE_MONTH = 5 / 1000;

/**
 * A cut uploaded seconds ago may not have been written to its video row yet —
 * the assembly step uploads, waits for Stream to finish encoding, then patches
 * the row. Anything younger than this is left alone whatever it looks like.
 */
const MIN_AGE_HOURS = 24;

/**
 * Is a video shown to be the pipeline's own? PURE.
 *
 * By the worker's stamp (`madeByPipeline`), or — phase1069.15 — by being a
 * replaced cut: an assembly row names it and nothing that plays does. An
 * assembly is the pipeline's own output, and Cloudflare keeps only a video's
 * `name`, so the stamp is on none of the account's 1,006 videos (2026-12-20,
 * the account full at 1,000 minutes; owner: 「b」 — delete the replaced cuts).
 * A video nothing points at still needs the stamp: it may be someone's upload.
 */
export function provenOurs(stamped: boolean | undefined, klass: ClassifiedAsset['klass']): boolean {
  return stamped === true || klass === 'superseded';
}

export function classifyStreamAssets(input: {
  assets: StreamAsset[];
  /** uid → what still points at it. Absent = nothing in the database does. */
  refs: Map<string, RefKind>;
  now?: number;
  minAgeHours?: number;
}): OrphanReport {
  const now = input.now ?? Date.now();
  const minAge = (input.minAgeHours ?? MIN_AGE_HOURS) * 3_600_000;

  const assets = input.assets.map((a): ClassifiedAsset => {
    const ref = input.refs.get(a.uid);
    return {
      ...a,
      klass: ref === 'live' ? 'live' : ref === 'superseded' ? 'superseded' : 'unreferenced',
      minutes: (a.duration ?? 0) / 60,
    };
  });

  const buckets: OrphanReport['buckets'] = {
    live: { count: 0, minutes: 0, usdPerMonth: 0 },
    superseded: { count: 0, minutes: 0, usdPerMonth: 0 },
    unreferenced: { count: 0, minutes: 0, usdPerMonth: 0 },
  };
  for (const a of assets) {
    const b = buckets[a.klass];
    b.count += 1;
    b.minutes += a.minutes;
    b.usdPerMonth = b.minutes * USD_PER_MINUTE_MONTH;
  }

  const deletable = assets.filter(
    (a) =>
      a.klass !== 'live' &&
      provenOurs(a.madeByPipeline, a.klass) &&
      now - new Date(a.created).getTime() >= minAge,
  );

  return { assets, buckets, deletable };
}

/**
 * The uid → reference map, from rows the caller has already read.
 *
 * `live` wins over `superseded` wherever both claim a uid: one assembly row
 * going stale does not retire a cut that a video row still plays.
 */
export function buildRefMap(input: {
  /** uids reachable through a video row, a community cover, anything a viewer hits. */
  live: Array<string | null | undefined>;
  /** uids held only by tour assembly rows. */
  assemblies: Array<string | null | undefined>;
}): Map<string, RefKind> {
  const refs = new Map<string, RefKind>();
  for (const uid of input.assemblies) if (uid) refs.set(uid, 'superseded');
  for (const uid of input.live) if (uid) refs.set(uid, 'live');
  return refs;
}

/** One film assembly row, of a community (its own film or a Spotlight) or a city. */
export type FilmCutRow = {
  /** What the cut is a cut OF: `community:<id>`, `city:<id>` or `spotlight:<agent film id>`. */
  film: string;
  status: string;
  created_at: string;
  cf_stream_uid: string | null;
  /** The cut whose sound track a queued re-cut is about to take (phase613). */
  audio_from?: string | null;
  /** The cut whose picture a queued re-cut is about to take (phase1285). */
  picture_from?: string | null;
};

/**
 * Which place-film cuts are playing, and which were replaced (phase615). PURE.
 *
 * A community's film and a city's film are played straight from their newest
 * ready assembly — no video row points at them. Until this existed the panel
 * read every `tour_assemblies` uid as `superseded` and did not read
 * `city_tour_assemblies` at all, so the film on show in every community was
 * offered for deletion after a day, and every city's film looked unreferenced.
 *
 *   live        the newest ready cut of each community's own film and of each
 *               city's film; every cut of an agent's Spotlight (a Spotlight
 *               names its cut by id and keeps one per voice); a cut some
 *               queued re-cut takes its sound or its picture from
 *   superseded  every other cut that still has a video
 */
export function splitFilmCuts(rows: FilmCutRow[]): { live: string[]; superseded: string[] } {
  const live = new Set<string>();
  const newest = new Map<string, FilmCutRow>();
  for (const r of rows) {
    if (['held', 'pending', 'processing'].includes(r.status)) {
      if (r.audio_from) live.add(r.audio_from);
      if (r.picture_from) live.add(r.picture_from);
    }
    if (!r.cf_stream_uid) continue;
    if (r.film.startsWith('spotlight:')) {
      live.add(r.cf_stream_uid);
      continue;
    }
    if (r.status !== 'ready') continue;
    const held = newest.get(r.film);
    if (!held || r.created_at > held.created_at) newest.set(r.film, r);
  }
  for (const r of newest.values()) live.add(r.cf_stream_uid as string);
  const superseded = rows
    .map((r) => r.cf_stream_uid)
    .filter((uid): uid is string => !!uid && !live.has(uid));
  return { live: [...live], superseded: [...new Set(superseded)] };
}
