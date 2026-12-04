import { describe, expect, it } from 'vitest';
import {
  TOUR_END_CARD_S,
  TOUR_XFADE_S,
  bodyStopAt,
  endCardStart,
  tourSegments,
} from './tour-segments';

const clip = (poi: string, duration_s: number, name = poi) => ({
  poi_id: poi,
  poi_name: name,
  duration_s,
});

/** The last clip of a film the worker recorded with no end card. */
const lastClip = (poi: string, duration_s: number) => ({ ...clip(poi, duration_s), end_card_s: 0 });

describe('tourSegments', () => {
  /**
   * The guard this file exists for. `scripts/ken-burns/xfade.py` documents
   * `crossfade_offsets([3,3,3], 0.5) → [2.5, 5.0]`, and `clip_start_times`
   * turns that into starts of `[0, 3.0, 5.5]` over a total of 8.0s. Three
   * clips of three different places must land on exactly those boundaries.
   *
   * If the render worker's xfade ever changes, THIS is the test that should go
   * red — see the module header.
   */
  it('places boundaries where the render worker starts each clip', () => {
    const segments = tourSegments([clip('a', 3), clip('b', 3), lastClip('c', 3)]);
    expect(segments.map((s) => s.name)).toEqual(['a', 'b', 'c']);
    expect(segments.map((s) => s.endFraction)).toEqual([3.0 / 8, 5.5 / 8, 1]);
  });

  /**
   * Pins the SIZE of the crossfade correction, because the module header used
   * to overstate it. Laid out as fractions, most of the 0.5s overlap cancels
   * against the shortened total: the worst boundary on a 3-clip film moves
   * 3.8% of the bar, and on a 14-clip film 1.2%. Small, real, and not the
   * "visibly out of step" the first draft claimed.
   */
  it('corrects boundaries by a few percent, not by a few tenths', () => {
    const three = tourSegments([clip('a', 3), clip('b', 3), lastClip('c', 3)]);
    const drift3 = Math.max(
      ...three.map((s, i) => Math.abs(s.endFraction - (i + 1) / three.length)),
    );
    expect(drift3).toBeGreaterThan(0.02);
    expect(drift3).toBeLessThan(0.05);

    const many = tourSegments(
      Array.from({ length: 14 }, (_, i) =>
        i === 13 ? lastClip(`p${i}`, 3.25) : clip(`p${i}`, 3.25),
      ),
    );
    const drift14 = Math.max(
      ...many.map((s, i) => Math.abs(s.endFraction - (i + 1) / many.length)),
    );
    expect(drift14).toBeLessThan(0.02);
  });

  it('groups consecutive clips of the same place into one dash', () => {
    // The real shape: the planner cuts about three clips per place.
    const segments = tourSegments([
      clip('park', 3),
      clip('park', 3),
      clip('park', 3),
      clip('cafe', 3),
      clip('cafe', 3),
    ]);
    expect(segments.map((s) => s.name)).toEqual(['park', 'cafe']);
  });

  it('keeps a named shot of a place apart from an unnamed one beside it', () => {
    // A city film names only real places (phase331): the concert lawn and the
    // sculpture after it are filed under one place, and only the lawn is named.
    const segments = tourSegments([
      clip('town-center', 4, 'Town Center Park'),
      clip('town-center', 4, ''),
      clip('town-center', 4, ''),
    ]);
    expect(segments.map((s) => s.name)).toEqual(['Town Center Park', '']);
  });

  it("splits one place at a chapter boundary and carries a chapter's own label", () => {
    // A city film (phase345): the club is in the signature chapter, then the
    // same place opens the outdoor chapter. Two stretches, or no boundary.
    const segments = tourSegments([
      { ...clip('club', 4, 'Athletic Club'), bucket: 'signature', bucket_label: 'Golf' },
      { ...clip('club', 4, 'Athletic Club'), bucket: 'signature', bucket_label: 'Golf' },
      { ...clip('club', 4, 'Athletic Club'), bucket: 'outdoor' },
    ]);
    expect(segments.map((s) => [s.bucket, s.bucketLabel])).toEqual([
      ['signature', 'Golf'],
      ['outdoor', undefined],
    ]);
  });

  it('does not merge a place the film returns to later', () => {
    const segments = tourSegments([clip('a', 3), clip('b', 3), clip('a', 3)]);
    expect(segments.map((s) => s.name)).toEqual(['a', 'b', 'a']);
  });

  it('always completes the bar', () => {
    const segments = tourSegments([clip('a', 2.5), clip('b', 4.5), clip('c', 3.25)]);
    expect(segments[segments.length - 1]?.endFraction).toBe(1);
  });

  it('rises monotonically', () => {
    const segments = tourSegments([clip('a', 2), clip('b', 4.5), clip('c', 3), clip('d', 2)]);
    const fractions = segments.map((s) => s.endFraction);
    for (let i = 1; i < fractions.length; i++) {
      expect(fractions[i] ?? 0).toBeGreaterThan(fractions[i - 1] ?? 0);
    }
  });

  it('falls back to no segments rather than to wrong ones', () => {
    expect(tourSegments(null)).toEqual([]);
    expect(tourSegments([])).toEqual([]);
    expect(tourSegments('not an array')).toEqual([]);
    // One unreadable duration invalidates every boundary after it.
    expect(tourSegments([clip('a', 3), { poi_id: 'b', poi_name: 'b' }])).toEqual([]);
    expect(tourSegments([clip('a', 3), clip('b', 0)])).toEqual([]);
    // Clips shorter than the transitions between them are not a timeline.
    expect(tourSegments([clip('a', 0.2), clip('b', 0.2)])).toEqual([]);
  });

  it('keeps a clip with no poi id as its own dash', () => {
    const segments = tourSegments([
      { poi_name: 'Somewhere', duration_s: 3 },
      { poi_name: 'Somewhere', duration_s: 3 },
    ]);
    // Grouped on the NAME when there is no id — same place, one dash.
    expect(segments).toHaveLength(1);
  });

  /**
   * phase174: the distance rides along with the name. The two were one object
   * while the render worker burned them into the film; the card draws them now
   * and needs both off the same clip.
   */
  it('carries the clip distance onto the segment', () => {
    const segments = tourSegments([
      { ...clip('a', 3), label_distance: '0 mi' },
      { ...clip('b', 3), label_distance: '2.4 mi' },
    ]);
    expect(segments.map((s) => s.distance)).toEqual(['0 mi', '2.4 mi']);
  });

  it('omits the distance when the clip has none', () => {
    const [segment] = tourSegments([clip('a', 3), clip('b', 3)]);
    expect(segment && 'distance' in segment).toBe(false);
  });

  it('matches the worker constants', () => {
    expect(TOUR_XFADE_S).toBe(0.5);
    // END_CARD_S 3.0 less END_CARD_FADE 0.6.
    expect(TOUR_END_CARD_S).toBe(2.4);
  });

  /**
   * Owner 2026-11-21: "照片和location有延迟". The end card was left out of the
   * total, so every boundary landed early as a fraction of the real film and
   * the label changed late — by 2.4s at the end of every film.
   */
  it('counts the end card in the film, inside the last place', () => {
    // 3 + 3 + 3 - 2 x 0.5 = 8s of clips, then 2.4s of card: 10.4s.
    const segments = tourSegments([clip('a', 3), clip('b', 3), clip('c', 3)]);
    expect(segments.map((s) => s.endFraction)).toEqual([3.0 / 10.4, 5.5 / 10.4, 1]);
  });

  it('uses the end card the worker recorded', () => {
    const segments = tourSegments([clip('a', 3), clip('b', 3), { ...clip('c', 3), end_card_s: 1 }]);
    expect(segments[0]?.endFraction).toBe(3.0 / 9);
  });

  it('leaves out a clip the worker skipped', () => {
    const segments = tourSegments([
      clip('a', 3),
      { ...clip('b', 3), skipped: true },
      lastClip('c', 3),
    ]);
    expect(segments.map((s) => s.name)).toEqual(['a', 'c']);
    expect(segments[0]?.endFraction).toBe(3.0 / 5.5);
  });
});

describe('endCardStart', () => {
  it('is where the cut ends and the end card begins', () => {
    const clips = [
      { poi_id: 'a', poi_name: 'A', duration_s: 4 },
      { poi_id: 'b', poi_name: 'B', duration_s: 4, end_card_s: 2.4 },
    ];
    // cut = 8 − 0.5 = 7.5; total = 9.9
    expect(endCardStart(clips)).toBeCloseTo(7.5 / 9.9);
  });

  it('answers a lead earlier when asked, for a card that fades in', () => {
    const clips = [
      { poi_id: 'a', poi_name: 'A', duration_s: 4 },
      { poi_id: 'b', poi_name: 'B', duration_s: 4, end_card_s: 2.4 },
    ];
    expect(endCardStart(clips, undefined, 1)).toBeCloseTo(6.5 / 9.9);
  });

  it('says nothing for a clip list it cannot read', () => {
    expect(endCardStart(null)).toBeNull();
    expect(endCardStart([{ poi_name: 'A' }])).toBeNull();
  });
});

describe('the body cut (phase678)', () => {
  const clips = [
    { poi_id: 'a', poi_name: 'A', duration_s: 4 },
    { poi_id: 'b', poi_name: 'B', duration_s: 4, end_card_s: 2.4 },
  ];

  it('lays the bar over the shots alone', () => {
    const segs = tourSegments(clips, undefined, true);
    // A ends where B starts (this file's timeline): 4 of the 7.5-second cut.
    expect(segs[0]?.endFraction).toBeCloseTo(4 / 7.5);
    expect(segs[1]?.endFraction).toBe(1);
  });

  it('stops the body a little before its end', () => {
    expect(bodyStopAt(clips, 0.4)).toBeCloseTo(7.1 / 7.5);
    expect(bodyStopAt(null, 0.4)).toBeNull();
  });
});
