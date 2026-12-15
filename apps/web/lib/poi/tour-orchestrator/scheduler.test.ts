import { describe, expect, it } from 'vitest';
import type { Amenity } from './amenity';
import { GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS } from './fixtures/peachtree-corners';
import {
  CANVAS_H,
  CANVAS_W,
  DEPTHFLOW_MAX_OVERFLOW,
  DEPTHFLOW_MOVES,
  DURATION_MAX,
  DURATION_MIN,
  KEN_BURNS_MOVES,
  SEEDANCE_MAX_CLIPS,
  SEEDANCE_MIN_DURATION,
  TOUR_TARGET_MAX_S,
  TOUR_TARGET_MIN_S,
  depthflowAmplitude,
  depthflowQuota,
  durationFor,
  isPanorama,
  isTooLowRes,
  onScreenS,
  overflow,
  scheduleClips,
  scheduleInOrder,
  seedanceBlocker,
  upscaleFactor,
} from './scheduler';
import type { PhotoAnnotation, PhotoMeta } from './types';

const plan = () => scheduleClips(GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS);

describe('overflow', () => {
  // Restated for the 0.685 card canvas (2026-08-19). The spec §4.1 figures
  // these replace — 0.250 / 0.625 / 0.734 — were measured against 9:16.
  it('matches the three known values exactly', () => {
    expect(overflow(3024, 4032)).toBeCloseTo(0.086, 3);
    expect(overflow(3456, 2304)).toBeCloseTo(0.543, 3);
    expect(overflow(2000, 947)).toBeCloseTo(0.676, 3);
  });

  it('is zero on an exact canvas frame and never negative', () => {
    expect(overflow(CANVAS_W, CANVAS_H)).toBeCloseTo(0, 10);
    expect(overflow(0, 0)).toBe(0);
  });

  it('puts 3:4 portrait and 4:3 landscape on opposite sides of the threshold', () => {
    expect(overflow(3024, 4032)).toBeLessThan(DEPTHFLOW_MAX_OVERFLOW);
    expect(overflow(4032, 3024)).toBeGreaterThan(DEPTHFLOW_MAX_OVERFLOW);
  });
});

describe('upscaleFactor / isTooLowRes', () => {
  it('measures enlargement against the canvas, not pixel count', () => {
    // The frame the owner flagged (2026-08-17). 3.49x on the 0.685 canvas,
    // where it was 4.25x on 9:16 — a shorter canvas needs less enlargement from
    // a landscape source. Still far past MAX_UPSCALE, so the verdict holds.
    expect(upscaleFactor(680, 497)).toBeCloseTo(3.49, 2);
    expect(isTooLowRes(680, 497)).toBe(true);
    // Same pixels, different shape, different verdict: a portrait frame reaches
    // the canvas height with far less enlargement than a landscape one.
    expect(upscaleFactor(497, 680)).toBeLessThan(upscaleFactor(680, 497));
  });

  it('keeps everything a normal Places fetch returns', () => {
    for (const [w, h] of [
      [3200, 2400],
      [3456, 2304],
      [3024, 4032],
      [4800, 3200],
    ] as const) {
      expect(upscaleFactor(w, h)).toBeLessThan(1);
      expect(isTooLowRes(w, h)).toBe(false);
    }
  });

  it('measures a panorama by the cover crop the worker renders', () => {
    // 2000x947 fills the canvas height at 1.83x — soft, but inside the limit.
    expect(isPanorama(2000, 947)).toBe(true);
    expect(upscaleFactor(2000, 947)).toBeCloseTo(1.83, 2);
    expect(isTooLowRes(2000, 947)).toBe(false);
    // A site's page banner is not: 400px has to become 1576.
    expect(isTooLowRes(1650, 400)).toBe(true);
  });

  it('treats a missing size as unusable rather than as fine', () => {
    expect(upscaleFactor(0, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(isTooLowRes(0, 0)).toBe(true);
  });
});

describe('durationFor', () => {
  it('stays inside [2.0, 4.5]', () => {
    for (const w of [0, 0.25, 0.5, 0.75, 1]) {
      const d = durationFor(w, 3024, 4032, 'kenburns');
      expect(d).toBeGreaterThanOrEqual(DURATION_MIN);
      expect(d).toBeLessThanOrEqual(DURATION_MAX);
    }
  });

  it('shortens low resolution to the floor whatever the emotional weight', () => {
    expect(durationFor(0.4, 680, 497, 'kenburns')).toBe(2.0);
    expect(durationFor(1.0, 680, 497, 'kenburns')).toBe(2.0);
  });

  it('gives Seedance the provider floor of 4s', () => {
    expect(durationFor(0.1, 3024, 4032, 'seedance')).toBe(SEEDANCE_MIN_DURATION);
    expect(durationFor(0.5, 3024, 4032, 'kenburns')).toBe(3.0);
  });
});

describe('depthflowQuota', () => {
  it('targets 40% and stays within [1/3, 1/2]', () => {
    for (let n = 4; n <= 40; n++) {
      const q = depthflowQuota(n);
      expect(q / n).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
      expect(q / n).toBeLessThanOrEqual(1 / 2 + 1e-9);
    }
    expect(depthflowQuota(10)).toBe(4);
  });

  it('never drops below 2 on a short tour', () => {
    expect(depthflowQuota(3)).toBe(2);
    expect(depthflowQuota(0)).toBe(0);
  });
});

describe('depthflowAmplitude', () => {
  it('falls with the crop and floors at 0.25', () => {
    expect(depthflowAmplitude(0.25)).toBeCloseTo(0.75, 10);
    expect(depthflowAmplitude(0.9)).toBe(0.25);
  });
});

describe('scheduleClips — golden fixture', () => {
  it('is deterministic across 100 runs', () => {
    const first = JSON.stringify(plan());
    for (let i = 0; i < 99; i++) {
      expect(JSON.stringify(scheduleClips(GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS))).toBe(first);
    }
  });

  it('keeps every photo and numbers the order', () => {
    const { clips } = plan();
    expect(clips).toHaveLength(GOLDEN_PHOTOS.length);
    expect(clips.map((c) => c.sort_order)).toEqual(clips.map((_, i) => i));
  });

  it('opens with the opener and closes with the closer', () => {
    const { clips } = plan();
    const roleOf = (id: string) =>
      GOLDEN_ANNOTATIONS.find((a) => a.photo_id === id)!.narrative_role;
    expect(roleOf(clips[0]!.photo_id)).toBe('opener');
    expect(roleOf(clips[clips.length - 1]!.photo_id)).toBe('closer');
  });

  it('opens on the community itself when an amenities photo qualifies', () => {
    // Two equally-valid openers, and the amenities one is the WEAKER of the
    // pair on emotion — so picking it proves the bucket bias, not the tiebreak.
    const base = GOLDEN_PHOTOS.slice(0, 6);
    const photos: PhotoMeta[] = [
      { ...base[0]!, bucket: 'amenities', poi_name: 'Aberdeen Clubhouse' },
      ...base.slice(1),
    ];
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({
      ...a,
      poi_pair_with: null,
      pair_role: null,
      narrative_role:
        a.photo_id === photos[0]!.photo_id || a.photo_id === photos[1]!.photo_id
          ? 'opener'
          : 'establishing',
      emotional_weight: a.photo_id === photos[0]!.photo_id ? 0.4 : 0.9,
    }));
    const { clips } = scheduleClips(annotations, photos);
    expect(clips[0]!.photo_id).toBe(photos[0]!.photo_id);
  });

  it('promotes a wide amenity shot when the Curator gave the opener elsewhere', () => {
    // The real Aberdeen case: across 25 photos the Curator marked one opener,
    // a school, and labelled every amenity photo 'establishing'. The community
    // still has to lead, so an amenity establishing shot outranks a
    // neighbourhood opener for the slot.
    const base = GOLDEN_PHOTOS.slice(0, 6);
    const photos: PhotoMeta[] = [
      { ...base[0]!, bucket: 'amenities', poi_name: 'Aberdeen Clubhouse' },
      ...base.slice(1),
    ];
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({
      ...a,
      poi_pair_with: null,
      pair_role: null,
      // Nothing in the amenities bucket is an opener; a later photo is.
      narrative_role: a.photo_id === photos[1]!.photo_id ? 'opener' : 'establishing',
      emotional_weight: a.photo_id === photos[0]!.photo_id ? 0.4 : 0.9,
    }));
    const { clips } = scheduleClips(annotations, photos);
    expect(clips[0]!.photo_id).toBe(photos[0]!.photo_id);
  });

  it('plays the whole community act before anything outside it', () => {
    // Owner 2026-08-19: the community comes first as a block, not one opener
    // clip with the rest scattered through the film.
    const base = GOLDEN_PHOTOS.slice(0, 8);
    const amenityIds = new Set([base[0]!.photo_id, base[3]!.photo_id, base[5]!.photo_id]);
    const photos: PhotoMeta[] = base.map((p) =>
      amenityIds.has(p.photo_id) ? { ...p, bucket: 'amenities', poi_name: 'Aberdeen Pool' } : p,
    );
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({ ...a, poi_pair_with: null, pair_role: null }));

    const { clips } = scheduleClips(annotations, photos);
    const isAmenity = clips.map((c) => amenityIds.has(c.photo_id));
    const lastAmenity = isAmenity.lastIndexOf(true);
    const firstOutside = isAmenity.indexOf(false);

    expect(lastAmenity).toBe(amenityIds.size - 1);
    expect(firstOutside).toBe(amenityIds.size);
    // And no outside clip is stranded inside the community act.
    expect(isAmenity.slice(0, amenityIds.size).every(Boolean)).toBe(true);
  });

  it('shows each amenity once, in walk-through order', () => {
    // Owner 2026-08-19: "why do we start with pool, then go back to pool again
    // and again". Five pool clips, two courts, one clubhouse — the pool must
    // not be interleaved with the others, and the clubhouse leads.
    const base = GOLDEN_PHOTOS.slice(0, 8);
    const layout: Array<[string, string]> = [
      ['Aberdeen Pool', 'p'],
      ['Aberdeen Tennis Courts', 't'],
      ['Aberdeen Pool', 'p'],
      ['Aberdeen Clubhouse', 'c'],
      ['Aberdeen Pool', 'p'],
      ['Aberdeen Tennis Courts', 't'],
      ['Aberdeen Pool', 'p'],
      ['Aberdeen Pool', 'p'],
    ];
    const photos: PhotoMeta[] = base.map((p, i) => ({
      ...p,
      bucket: 'amenities',
      poi_name: layout[i]![0],
      poi_id: layout[i]![0],
    }));
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({ ...a, poi_pair_with: null, pair_role: null }));

    const { clips } = scheduleClips(annotations, photos);
    const nameOf = new Map(photos.map((p) => [p.photo_id, p.poi_name]));
    const sequence = clips.map((c) => nameOf.get(c.photo_id)!);

    // Each amenity occupies exactly one contiguous run.
    const runs = sequence.filter((n, i) => n !== sequence[i - 1]);
    expect(runs).toEqual([...new Set(runs)]);
    // And they run clubhouse → pool → courts.
    expect(runs).toEqual(['Aberdeen Clubhouse', 'Aberdeen Pool', 'Aberdeen Tennis Courts']);
  });

  it('splits one community POI by amenity, and walks it in order', () => {
    // Bellmoore Park's whole gallery landed on a single synthetic POI, so
    // grouping on `poi_id` collapsed the act into one undifferentiated block —
    // and the cap that keys on the same field left it three streetscapes of
    // houses and no amenity at all (owner 2026-08-23). The amenity is the key.
    const base = GOLDEN_PHOTOS.slice(0, 6);
    const layout: Amenity[] = ['pool', 'streetscape', 'entrance', 'pool', 'clubhouse', 'entrance'];
    const photos: PhotoMeta[] = base.map((p, i) => ({
      ...p,
      bucket: 'amenities',
      poi_id: 'one-synthetic-poi',
      poi_name: 'Bellmoore Park Bellmoore Park',
      amenity: layout[i]!,
    }));
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({ ...a, poi_pair_with: null, pair_role: null }));

    const { clips } = scheduleClips(annotations, photos);
    const amenityOf = new Map(photos.map((p) => [p.photo_id, p.amenity!]));
    const sequence = clips.map((c) => amenityOf.get(c.photo_id)!);
    const runs = sequence.filter((a, i) => a !== sequence[i - 1]);

    // Each amenity is one contiguous run, and the houses come last.
    expect(runs).toEqual([...new Set(runs)]);
    expect(runs).toEqual(['entrance', 'clubhouse', 'pool', 'streetscape']);
  });

  it('plays the shops outside the gate after the streets (phase656)', () => {
    const base = GOLDEN_PHOTOS.slice(0, 3);
    const layout: Amenity[] = ['nearby', 'streetscape', 'entrance'];
    const photos: PhotoMeta[] = base.map((p, i) => ({
      ...p,
      bucket: 'amenities',
      poi_id: 'one-synthetic-poi',
      poi_name: 'The View at Shiloh Ridge',
      amenity: layout[i]!,
    }));
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({ ...a, poi_pair_with: null, pair_role: null }));

    const { clips } = scheduleClips(annotations, photos);
    const amenityOf = new Map(photos.map((p) => [p.photo_id, p.amenity!]));
    expect(clips.slice(0, 3).map((c) => amenityOf.get(c.photo_id))).toEqual([
      'entrance',
      'streetscape',
      'nearby',
    ]);
  });

  it('opens on a video that reads the community name, ahead of the opener', () => {
    // The Shiloh Ridge gate video (phase655): two entrance shots, the Curator's
    // opener a photo of the drive — the video with the sign still plays first.
    const base = GOLDEN_PHOTOS.slice(0, 4);
    const layout: Amenity[] = ['streetscape', 'entrance', 'pool', 'entrance'];
    const photos: PhotoMeta[] = base.map((p, i) => ({
      ...p,
      bucket: 'amenities',
      poi_id: 'one-synthetic-poi',
      poi_name: 'The View at Shiloh Ridge',
      amenity: layout[i]!,
      ...(i === 3 ? { names_community: true } : {}),
    }));
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter((a) =>
      ids.has(a.photo_id),
    ).map((a) => ({
      ...a,
      poi_pair_with: null,
      pair_role: null,
      narrative_role: a.photo_id === base[1]!.photo_id ? 'opener' : 'detail',
    }));

    const { clips } = scheduleClips(annotations, photos);
    expect(clips[0]!.photo_id).toBe(base[3]!.photo_id);
    expect(clips[1]!.photo_id).toBe(base[1]!.photo_id);
  });

  it('does not pair two amenities — the entrance still opens (Dove Lake, phase1045)', () => {
    // Vivian's Dove Lake Spotlight: the Curator paired her lake (wide, opener)
    // with her entrance sign (close), and the pair played lake → sign (owner
    // 2026-12-16: 「第二张是大门应该放到第一个」).
    const base = GOLDEN_PHOTOS.slice(0, 2);
    const layout: Amenity[] = ['lake', 'entrance'];
    const photos: PhotoMeta[] = base.map((p, i) => ({
      ...p,
      bucket: 'amenities',
      poi_id: 'one-synthetic-poi',
      poi_name: 'Dove Lake',
      amenity: layout[i]!,
    }));
    const [lake, sign] = [base[0]!.photo_id, base[1]!.photo_id];
    const annotations: PhotoAnnotation[] = GOLDEN_ANNOTATIONS.filter(
      (a) => a.photo_id === lake || a.photo_id === sign,
    ).map((a) => ({
      ...a,
      poi_pair_with: a.photo_id === lake ? sign : lake,
      pair_role: a.photo_id === lake ? 'wide' : 'close',
      narrative_role: a.photo_id === lake ? 'opener' : 'detail',
    }));

    const { clips } = scheduleClips(annotations, photos);
    expect(clips.map((c) => c.photo_id)).toEqual([sign, lake]);
  });

  it('leaves the opener alone on a tour with no amenities bucket', () => {
    // The listing path must be untouched by the community bias.
    const { clips } = plan();
    const roleOf = (id: string) =>
      GOLDEN_ANNOTATIONS.find((a) => a.photo_id === id)!.narrative_role;
    expect(roleOf(clips[0]!.photo_id)).toBe('opener');
  });

  it('keeps a wide→close pair adjacent and in order', () => {
    const { clips } = plan();
    for (const a of GOLDEN_ANNOTATIONS) {
      if (!a.poi_pair_with || a.pair_role !== 'wide') continue;
      const wide = clips.findIndex((c) => c.photo_id === a.photo_id);
      const close = clips.findIndex((c) => c.photo_id === a.poi_pair_with);
      expect(close).toBe(wide + 1);
    }
  });

  it('caps Seedance at the cost gate and only on eligible photos', () => {
    const { clips } = plan();
    const seedance = clips.filter((c) => c.engine === 'seedance');
    expect(seedance.length).toBeLessThanOrEqual(SEEDANCE_MAX_CLIPS);
    for (const c of seedance) {
      const a = GOLDEN_ANNOTATIONS.find((x) => x.photo_id === c.photo_id)!;
      expect(a.has_natural_motion).toBe(true);
      expect(a.has_readable_brand_signage).toBe(false);
      expect(a.people_prominence).not.toBe('foreground');
      expect(['nature', 'open_space']).toContain(a.dominant_subject);
      expect(c.letterbox).toBe(false);
    }
  });

  it('takes a lower cap from the caller, and spends it on clips already paid for first', () => {
    const free = plan().clips.filter((c) => c.engine === 'seedance');
    expect(free.length).toBeGreaterThan(1);
    // The film's own choice, capped at one: the strongest frame.
    const one = scheduleClips(GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS, { max: 1 }).clips.filter(
      (c) => c.engine === 'seedance',
    );
    expect(one).toHaveLength(1);
    // With a weaker frame's clip already rendered, that one is reused instead.
    const cached = free.at(-1)!.photo_id;
    const reused = scheduleClips(GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS, {
      max: 1,
      ready: new Set([cached]),
    }).clips.filter((c) => c.engine === 'seedance');
    expect(reused.map((c) => c.photo_id)).toEqual([cached]);
  });

  it('holds DepthFlow to [1/3, 1/2] of the non-Seedance pool, never adjacent', () => {
    const { clips } = plan();
    const pool = clips.filter((c) => c.engine !== 'seedance');
    const df = pool.filter((c) => c.engine === 'depthflow');
    expect(df.length / pool.length).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
    expect(df.length / pool.length).toBeLessThanOrEqual(1 / 2 + 1e-9);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i]!.engine === 'depthflow' && clips[i - 1]!.engine === 'depthflow').toBe(false);
    }
  });

  it('never repeats a move on adjacent clips', () => {
    const { clips } = plan();
    for (const [prev, next] of clips.slice(0, -1).map((c, i) => [c, clips[i + 1]] as const)) {
      expect(next?.move).not.toBe(prev.move);
    }
  });

  it('draws moves from the engine catalogue only', () => {
    const { clips } = plan();
    for (const c of clips) {
      if (c.letterbox) {
        expect(['pan_lr', 'pan_rl']).toContain(c.move);
      } else if (c.engine === 'depthflow') {
        expect(DEPTHFLOW_MOVES as readonly string[]).toContain(c.move);
      } else if (c.engine === 'kenburns') {
        expect(KEN_BURNS_MOVES as readonly string[]).toContain(c.move);
      }
    }
    // The two moves the owner rejected on 2026-08-09 stay rejected.
    expect(DEPTHFLOW_MOVES as readonly string[]).not.toContain('orbit_to_subject');
    expect(DEPTHFLOW_MOVES as readonly string[]).not.toContain('rack_focus');
  });

  it('plans only Ken Burns modes the renderer implements', () => {
    // Every name must have a branch in kenburns_filter_v2 (generate.py).
    // `zoom-in` / `zoom-out` are the v1 vocabulary: the v2 filter has no branch
    // for them, so a clip planned zoom-out rendered as a slow push-in — the
    // opposite move (owner 2026-08-17). The Python side of this pin lives in
    // scripts/render-worker/tests/test_kenburns_modes.py.
    expect([...KEN_BURNS_MOVES]).toEqual([
      'push_in',
      'push_in_slow',
      'pull_back',
      'pan_lr',
      'pan_rl',
      'push_pan_lr',
      'push_pan_rl',
      'tilt_td',
    ]);
    for (const move of KEN_BURNS_MOVES) {
      expect(move).not.toMatch(/-/); // v1 names are hyphenated, v2 use _
    }
  });

  it('visits each POI once and runs each kind as one chapter', () => {
    // The adjacency rule INVERTED on 2026-08-19. It used to assert that two
    // different places of the same kind never adjoin; the owner asked for the
    // opposite — "same group content goes together, for example,
    // elementary/middle/high school should go one by one" — because Aberdeen's
    // cut split its three schools across five unrelated shots, and because
    // narration is written against the running order.
    const { clips } = plan();
    const poiOf = new Map(GOLDEN_PHOTOS.map((p) => [p.photo_id, p.poi_id]));

    const blocks: Array<{ poi: string; bucket: string }> = [];
    for (const c of clips) {
      const poi = poiOf.get(c.photo_id)!;
      if (blocks.at(-1)?.poi !== poi) blocks.push({ poi, bucket: c.bucket });
    }

    // Unchanged guarantee: a place is visited once, as one run.
    expect(blocks.map((b) => b.poi)).toEqual([...new Set(blocks.map((b) => b.poi))]);

    // A bucket occupies ONE contiguous span. The opener and closer are pinned
    // and may sit outside their own chapter, so allow those two exceptions.
    const spans: string[] = [];
    for (const b of blocks) if (spans.at(-1) !== b.bucket) spans.push(b.bucket);
    const extraSpans = spans.length - new Set(spans).size;
    expect(extraSpans).toBeLessThanOrEqual(2);
  });

  it('keeps every duration inside [2.0, 4.5]', () => {
    const { clips } = plan();
    for (const c of clips) {
      expect(c.duration_s).toBeGreaterThanOrEqual(DURATION_MIN);
      expect(c.duration_s).toBeLessThanOrEqual(DURATION_MAX);
      if (c.engine === 'seedance')
        expect(c.duration_s).toBeGreaterThanOrEqual(SEEDANCE_MIN_DURATION);
    }
  });

  it('lands the film inside the target on screen, crossfades taken off', () => {
    const { clips } = plan();
    const total = onScreenS(clips.map((c) => c.duration_s));
    expect(total).toBeGreaterThanOrEqual(TOUR_TARGET_MIN_S);
    expect(total).toBeLessThanOrEqual(TOUR_TARGET_MAX_S);
  });

  it('letterboxes the panorama instead of cropping 73% away', () => {
    const { clips } = plan();
    const pano = clips.find((c) => c.photo_id === 'caac3754-a837-4395-8506-55c7bb50b7b6')!;
    expect(isPanorama(2000, 947)).toBe(true);
    expect(pano.letterbox).toBe(true);
    expect(pano.engine).toBe('kenburns');
    expect(['pan_lr', 'pan_rl']).toContain(pano.move);
  });

  it('warns only about a quota that had to reach past the threshold', () => {
    // The fixture has fewer low-overflow photos than the 1/3 floor needs, so
    // the quota takes one or two over threshold and says so. The quota is the
    // constraint; the threshold is the preference. Nothing else may warn.
    const { warnings } = plan();
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.every((w) => w.code === 'depthflow_quota_over_threshold')).toBe(true);
  });
});

describe('scheduleClips — degenerate inputs', () => {
  it('fills the DepthFlow quota past the threshold and says so', () => {
    // Every photo 4:3 landscape → overflow 0.578, nothing qualifies on merit.
    const photos = GOLDEN_PHOTOS.map((p) => ({ ...p, width_px: 4032, height_px: 3024 }));
    const { clips, warnings } = scheduleClips(GOLDEN_ANNOTATIONS, photos);
    const pool = clips.filter((c) => c.engine !== 'seedance');
    const df = pool.filter((c) => c.engine === 'depthflow');
    expect(df.length / pool.length).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
    expect(warnings.some((w) => w.code === 'depthflow_quota_over_threshold')).toBe(true);
  });

  it('skips photos with no annotation or no pixel dimensions', () => {
    const photos = [...GOLDEN_PHOTOS.slice(0, 3), { ...GOLDEN_PHOTOS[3]!, width_px: 0 }];
    const { clips } = scheduleClips(GOLDEN_ANNOTATIONS, photos);
    expect(clips).toHaveLength(3);
  });

  it('says so when too few clips cannot reach 45s', () => {
    // 4 clips at the 4.5s ceiling is 18s — the target is unreachable, and the
    // pass must say that rather than stretch a clip past what it can carry.
    const photos = GOLDEN_PHOTOS.slice(0, 4);
    const ids = new Set(photos.map((p) => p.photo_id));
    const annotations = GOLDEN_ANNOTATIONS.filter((a) => ids.has(a.photo_id)).map((a) => ({
      ...a,
      poi_pair_with: null,
      pair_role: null,
    }));
    const { clips, warnings } = scheduleClips(annotations, photos);
    expect(clips.every((c) => c.duration_s <= DURATION_MAX)).toBe(true);
    expect(warnings.some((w) => w.code === 'tour_duration_off_target')).toBe(true);
  });

  it('trims a long tour back under 50s without going below any floor', () => {
    const photos: PhotoMeta[] = Array.from({ length: 20 }, (_, i) => ({
      photo_id: `2000000${i % 10}-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`,
      poi_id: `poi-${i}`,
      poi_name: `Place ${i}`,
      bucket: i % 2 === 0 ? 'outdoor' : 'shopping',
      width_px: 4032,
      height_px: 3024,
      description: 'A place.',
    }));
    const annotations: PhotoAnnotation[] = photos.map((p, i) => ({
      photo_id: p.photo_id,
      has_natural_motion: false,
      motion_hint: '',
      dominant_subject: 'open_space',
      has_visible_people: false,
      people_prominence: 'none',
      has_readable_brand_signage: false,
      has_overlay_text: false,
      has_rigid_geometry: false,
      narrative_role: 'establishing',
      time_of_day: 30 + i,
      emotional_weight: 0.9,
      poi_pair_with: null,
      pair_role: null,
      vo_line: '',
      chip_label: `Place ${i}`,
    }));
    const { clips, warnings } = scheduleClips(annotations, photos);
    const total = onScreenS(clips.map((c) => c.duration_s));
    expect(total).toBeLessThanOrEqual(TOUR_TARGET_MAX_S);
    expect(total).toBeGreaterThanOrEqual(TOUR_TARGET_MIN_S);
    for (const c of clips) {
      expect(c.duration_s).toBeGreaterThanOrEqual(
        c.engine === 'seedance' ? SEEDANCE_MIN_DURATION : DURATION_MIN,
      );
    }
    expect(warnings.some((w) => w.code === 'tour_duration_off_target')).toBe(false);
  });

  it('does not repeat a Seedance camera move on adjacent clips', () => {
    // Regression (curator-eval run 1, 2026-08-17): four open_space frames all
    // qualify for Seedance and all want a pull-back, so clips 5 and 6 came out
    // with the same move. The golden fixture never had two adjacent Seedance
    // clips of the same subject, so nothing caught it.
    const photos: PhotoMeta[] = [0, 1, 2, 3].map((i) => ({
      photo_id: `1000000${i}-0000-4000-8000-00000000000${i}`,
      poi_id: `poi-${i}`,
      poi_name: `Park ${i}`,
      bucket: 'outdoor',
      width_px: 4032,
      height_px: 3024,
      description: 'An open lawn with trees at the edge.',
    }));
    const annotations: PhotoAnnotation[] = photos.map((p, i) => ({
      photo_id: p.photo_id,
      has_natural_motion: true,
      motion_hint: 'trees moving in the wind',
      dominant_subject: 'open_space',
      has_visible_people: false,
      people_prominence: 'none',
      has_readable_brand_signage: false,
      has_overlay_text: false,
      has_rigid_geometry: false,
      narrative_role: 'establishing',
      time_of_day: 40 + i,
      emotional_weight: 0.8,
      poi_pair_with: null,
      pair_role: null,
      vo_line: '',
      chip_label: `Park ${i}`,
    }));
    const { clips } = scheduleClips(annotations, photos);
    expect(clips.every((c) => c.engine === 'seedance')).toBe(true);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i]!.move).not.toBe(clips[i - 1]!.move);
    }
  });
});

describe('scheduleInOrder — a shot list whose order is already decided', () => {
  const metaById = new Map(GOLDEN_PHOTOS.map((p) => [p.photo_id, p]));
  const shots = GOLDEN_ANNOTATIONS.flatMap((annotation) => {
    const meta = metaById.get(annotation.photo_id);
    return meta ? [{ annotation, meta }] : [];
  });
  const first = shots[0]?.annotation.photo_id ?? '';

  it('keeps the order it was given', () => {
    const { clips } = scheduleInOrder(shots, new Set());
    expect(clips.map((c) => c.photo_id)).toEqual(shots.map((s) => s.annotation.photo_id));
  });

  it('spends Seedance on exactly the photos named, and on no others', () => {
    expect(scheduleInOrder(shots, new Set()).clips.some((c) => c.engine === 'seedance')).toBe(
      false,
    );
    const { clips } = scheduleInOrder(shots, new Set([first]));
    expect(clips.filter((c) => c.engine === 'seedance').map((c) => c.photo_id)).toEqual([first]);
  });

  it('directs like a community tour: a DepthFlow share, never on people, never the same move twice running', () => {
    const { clips } = scheduleInOrder(shots, new Set());
    const depthflow = clips.filter((c) => c.engine === 'depthflow');
    expect(depthflow.length).toBe(depthflowQuota(clips.length));
    const peopled = new Set(
      GOLDEN_ANNOTATIONS.filter((a) => a.people_prominence !== 'none').map((a) => a.photo_id),
    );
    expect(depthflow.some((c) => peopled.has(c.photo_id))).toBe(false);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i]?.move).not.toBe(clips[i - 1]?.move);
    }
    // The failure this exists for: a film that is all pans.
    const pans = clips.filter((c) => c.move === 'pan_lr' || c.move === 'pan_rl').length;
    expect(pans).toBeLessThan(clips.length / 2);
  });
});

describe('seedanceBlocker', () => {
  const base = GOLDEN_ANNOTATIONS[0] as PhotoAnnotation;
  const ok: PhotoAnnotation = {
    ...base,
    has_natural_motion: true,
    dominant_subject: 'nature',
    has_readable_brand_signage: false,
    people_prominence: 'none',
  };

  it('lets through a frame with real motion and nothing Seedance would redraw', () => {
    expect(seedanceBlocker(ok, false)).toBeNull();
  });

  it('says why not', () => {
    expect(seedanceBlocker({ ...ok, has_natural_motion: false }, false)).toBe(
      'nothing in it moves',
    );
    expect(seedanceBlocker({ ...ok, dominant_subject: 'building_facade' }, false)).toContain(
      'building facade',
    );
    expect(seedanceBlocker({ ...ok, people_prominence: 'foreground' }, false)).toBe(
      'people in the foreground',
    );
    expect(seedanceBlocker(ok, true)).toContain('panorama');
  });
});
