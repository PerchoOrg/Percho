/**
 * Which of a film's shots becomes its community's cover (phase564).
 *
 * The cover is the small photo a buyer sees wherever the community is listed
 * — "You may also like", search, saved, compare. It used to be the film's
 * first shot, and a film opens on the entrance: every new community's cover
 * was a stone sign, next to thirty-four older ones that were all the same
 * tree-lined street (owner 2026-12-02: 「3张preview照片总是很像」).
 *
 * So: one of the community's own shots, and the place rather than the way in
 * — water, a green, the pool, the clubhouse — before a sign, a street or a
 * row of homes. No people close up, no interiors. When nothing qualifies, the
 * first of its own shots; the film's first only where it has none of its own
 * (New Talley Station's cover was downtown Decatur, phase1588).
 *
 * Pure: the caller hands over the shots and each photo's tags.
 */

export type CoverShot = {
  photo_id?: string | null;
  bucket?: string | null;
  label?: string | null;
};

/** The fields read from `poi_photos.curator_tags` and `.ai_tags`. */
export type CoverPhotoTags = {
  dominant_subject?: string | null;
  people_prominence?: string | null;
  emotional_weight?: number | null;
  primary_category?: string | null;
};

/** Best first; a subject not listed here is never picked over the first shot. */
const SUBJECTS = ['nature', 'open_space', 'building_facade'];

function qualifies(shot: CoverShot, tags: CoverPhotoTags | undefined): tags is CoverPhotoTags {
  if (shot.bucket !== 'amenities' || !tags) return false;
  if (!SUBJECTS.includes(tags.dominant_subject ?? '')) return false;
  if (tags.primary_category === 'signage' || tags.primary_category === 'interior') return false;
  if (tags.people_prominence === 'foreground' || tags.people_prominence === 'midground') {
    return false;
  }
  // The way in, and the homes: what every community's cover already shows.
  return !/entrance|gate|neighbou?rhood|homes/i.test(shot.label ?? '');
}

/**
 * A cover imported with the community (`nextdoor/<slug>.jpg`) — a picture
 * from outside, mostly the same tree-lined street. A filmed community's
 * cover is replaced by one of its own shots (phase1051; 92 of 177 still had
 * one, because the step only filled an empty cover).
 */
export function isImportedCover(path: string | null | undefined): boolean {
  return Boolean(path?.startsWith('nextdoor/'));
}

/**
 * Whether a cover is still a photograph of the film: the fingerprint of its
 * file is one of theirs. A cover whose own file could not be read stands.
 */
export function coverStands(
  cover: string | null | undefined,
  film: readonly (string | null | undefined)[],
): boolean {
  return !cover || film.includes(cover);
}

export function pickCoverPhotoId(
  shots: readonly CoverShot[],
  tagsOf: (photoId: string) => CoverPhotoTags | undefined,
): string | null {
  let best: { id: string; rank: number; weight: number } | null = null;
  for (const shot of shots) {
    if (!shot.photo_id) continue;
    const tags = tagsOf(shot.photo_id);
    if (!qualifies(shot, tags)) continue;
    const rank = SUBJECTS.indexOf(tags.dominant_subject ?? '');
    const weight = tags.emotional_weight ?? 0;
    // Strictly better only, so the film's order settles a tie.
    if (!best || rank < best.rank || (rank === best.rank && weight > best.weight)) {
      best = { id: shot.photo_id, rank, weight };
    }
  }
  if (best) return best.id;
  const shown = shots.filter((s) => s.photo_id);
  return (shown.find((s) => s.bucket === 'amenities') ?? shown[0])?.photo_id ?? null;
}
