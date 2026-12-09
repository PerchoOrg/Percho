import { describe, expect, it } from 'vitest';
import { normalizeAnnotations } from './annotations';
import { GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS } from './fixtures/peachtree-corners';
import { guardClips } from './guard';
import { TOUR_TARGET_MAX_S, onScreenS, scheduleClips } from './scheduler';
import type { PhotoAnnotation, PhotoMeta } from './types';

/**
 * buildTourPlan itself calls the Curator and the VO Pass over the network, so
 * these cover the part that decides what the network results are allowed to
 * become: the exclusion filter, applied to the same annotations the plan uses.
 */
const WATERMARKED = 'f1b25f82-fa6e-4d87-a70c-ad8882708fb0';

/** Mirrors the filter in buildTourPlan. */
function excludeUnusable(annotations: PhotoAnnotation[]): {
  usable: PhotoAnnotation[];
  excluded: string[];
} {
  const excluded: string[] = [];
  const usable = annotations.filter((a) => {
    if (!a.has_overlay_text) return true;
    excluded.push(a.photo_id);
    return false;
  });
  return { usable, excluded };
}

describe('overlay-text photos never reach the tour', () => {
  it('the fixture pins the watermarked frame', () => {
    const a = GOLDEN_ANNOTATIONS.find((x) => x.photo_id === WATERMARKED)!;
    expect(a.has_overlay_text).toBe(true);
    // It is a normal park photo otherwise — that is the point. Nothing else
    // about it would have kept it out.
    expect(a.has_readable_brand_signage).toBe(false);
    expect(a.dominant_subject).toBe('open_space');
  });

  it('drops it before scheduling, and only it', () => {
    const { usable, excluded } = excludeUnusable(GOLDEN_ANNOTATIONS);
    expect(excluded).toEqual([WATERMARKED]);
    expect(usable).toHaveLength(GOLDEN_ANNOTATIONS.length - 1);
  });

  it('leaves no clip for that photo in the shot list', () => {
    const { usable } = excludeUnusable(GOLDEN_ANNOTATIONS);
    const { clips } = scheduleClips(usable, GOLDEN_PHOTOS);
    expect(clips.some((c) => c.photo_id === WATERMARKED)).toBe(false);
    expect(clips).toHaveLength(GOLDEN_PHOTOS.length - 1);
  });

  it('still produces a compliant plan without it', () => {
    const { usable } = excludeUnusable(GOLDEN_ANNOTATIONS);
    const scheduled = scheduleClips(usable, GOLDEN_PHOTOS);
    const { clips } = guardClips(scheduled.clips, usable, GOLDEN_PHOTOS);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i]!.move).not.toBe(clips[i - 1]!.move);
    }
    // The fixture's clips all at their longest play 52.5 s on screen, short
    // of the floor; the plan is still within its ceiling and not crushed.
    const total = onScreenS(clips.map((c) => c.duration_s));
    expect(total).toBeGreaterThanOrEqual(45);
    expect(total).toBeLessThanOrEqual(TOUR_TARGET_MAX_S);
  });

  it('a watermark on the opener does not strand the tour', () => {
    // The opener is load-bearing: dropping it must not leave the plan without
    // one, and the film must still start somewhere.
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.map((a) =>
      a.narrative_role === 'opener' ? { ...a, has_overlay_text: true } : a,
    );
    const { usable, excluded } = excludeUnusable(annotations);
    expect(excluded).toHaveLength(2);
    const { clips } = scheduleClips(usable, GOLDEN_PHOTOS);
    expect(clips.length).toBe(GOLDEN_PHOTOS.length - 2);
    expect(clips[0]).toBeDefined();
  });

  it('photos with no meta are still skipped for the usual reason', () => {
    const photos: PhotoMeta[] = GOLDEN_PHOTOS.slice(0, 4);
    const { usable } = excludeUnusable(GOLDEN_ANNOTATIONS);
    const { clips } = scheduleClips(usable, photos);
    expect(clips.length).toBeLessThanOrEqual(4);
  });
});

describe('cached annotations stay correct for a different batch', () => {
  /**
   * Caching per photo is only safe because the batch-level fields are
   * re-derived on read. These cover the cases where a cached value stops
   * fitting the set it is loaded into.
   */
  it('re-enforces one opener and one closer across a merged batch', () => {
    // Two photos cached as openers — e.g. each was the opener of an earlier,
    // smaller batch — now loaded together.
    const annotations = GOLDEN_ANNOTATIONS.map((a, i) =>
      i < 2 ? { ...a, narrative_role: 'opener' as const } : a,
    );
    const { annotations: fixed, warnings } = normalizeAnnotations(annotations);
    expect(fixed.filter((a) => a.narrative_role === 'opener')).toHaveLength(1);
    expect(warnings.some((w) => w.code === 'annotation_role_coerced')).toBe(true);
  });

  it('drops a cached pair whose partner is not in this batch', () => {
    const paired = GOLDEN_ANNOTATIONS.find((a) => a.poi_pair_with !== null)!;
    const withoutPartner = GOLDEN_ANNOTATIONS.filter((a) => a.photo_id !== paired.poi_pair_with);
    const { annotations: fixed, warnings } = normalizeAnnotations(withoutPartner);
    const survivor = fixed.find((a) => a.photo_id === paired.photo_id)!;
    expect(survivor.poi_pair_with).toBeNull();
    expect(survivor.pair_role).toBeNull();
    expect(warnings.some((w) => w.code === 'annotation_pair_unpaired')).toBe(true);
  });

  it('a fully cached batch still schedules identically', () => {
    // The value of the cache: same annotations in, same plan out, no call.
    const { usable } = excludeUnusable(GOLDEN_ANNOTATIONS);
    const direct = scheduleClips(usable, GOLDEN_PHOTOS);
    const roundTripped = normalizeAnnotations(
      JSON.parse(JSON.stringify(usable)) as unknown[],
    ).annotations;
    const viaCache = scheduleClips(roundTripped, GOLDEN_PHOTOS);
    expect(JSON.stringify(viaCache.clips)).toBe(JSON.stringify(direct.clips));
  });
});
