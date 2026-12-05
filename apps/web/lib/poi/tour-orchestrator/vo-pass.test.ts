import { describe, expect, it } from 'vitest';
import { GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS } from './fixtures/peachtree-corners';
import { type GuardedClip, guardClips } from './guard';
import { scheduleClips } from './scheduler';
import { assertNoSchoolAssignment, countWords, narrationStats } from './vo-pass';

const clips = (): GuardedClip[] =>
  guardClips(
    scheduleClips(GOLDEN_ANNOTATIONS, GOLDEN_PHOTOS).clips,
    GOLDEN_ANNOTATIONS,
    GOLDEN_PHOTOS,
  ).clips;

describe('countWords / narrationStats', () => {
  it('counts only the clips that carry a line', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  two  words ')).toBe(2);
    const stats = narrationStats(clips());
    expect(stats.words).toBeGreaterThan(0);
    expect(stats.spokenSeconds).toBeGreaterThan(0);
    expect(stats.spokenSeconds).toBeLessThan(clips().reduce((n, c) => n + c.duration_s, 0) + 0.001);
  });

  it('flags a line that cannot be read inside its own clip', () => {
    const [first, ...rest] = clips();
    const overlong = {
      ...first!,
      duration_s: 2.0,
      vo_line: 'one two three four five six seven eight nine ten',
    };
    const stats = narrationStats([overlong, ...rest]);
    expect(stats.overlong.map((o) => o.sort_order)).toContain(overlong.sort_order);
    expect(stats.overlong[0]!.maxWords).toBe(4); // floor(2.0 * 2.4)
  });
});

describe('assertNoSchoolAssignment', () => {
  it('throws rather than letting the phrasing ship', () => {
    const source = clips();
    const bad = [{ ...source[0]!, vo_line: 'The home is zoned for Simpson Elementary.' }];
    expect(() => assertNoSchoolAssignment(bad)).toThrow(/school assignment/);
  });

  it('passes the Curator drafts, which the Guard already cleaned', () => {
    expect(() => assertNoSchoolAssignment(clips())).not.toThrow();
  });
});
