/**
 * A film cut again keeps the lines of the sections that did not change
 * (phase1069.4 — owner 2026-12-20: 「如果有变化 能只对那一个模块的视频 编排
 * 配音变动但是不改变其它部分吗」).
 */

import { describe, expect, it } from 'vitest';
import {
  type StandingScript,
  buildNarrationPrompt,
  buildSections,
  mergeShortSections,
  runNarration,
  standingLines,
  standingScriptOf,
} from './narration';

const clip = (photo_id: string, bucket: string, poi_name: string, duration_s = 4) => ({
  photo_id,
  bucket,
  poi_name,
  duration_s,
});

const before = [
  clip('a1', 'amenities', 'Clubhouse'),
  clip('a2', 'amenities', 'Pool'),
  clip('s1', 'schools', 'Sharon Elementary', 6),
  clip('p1', 'outdoor', 'Sims Lake Park', 5),
  clip('p2', 'outdoor', 'Sims Lake Park', 5),
];
const sectionsBefore = mergeShortSections(buildSections(before));
const standing: StandingScript = {
  photoIds: before.map((c) => c.photo_id),
  sections: sectionsBefore,
  segments: [
    { index: 0, text: 'A clubhouse porch and a pool behind it.' },
    // the schools' section was left silent
    { index: 2, text: 'Sims Lake keeps a gazebo over still water.' },
  ],
  voice: 'Kore',
};

describe('standingLines', () => {
  it('keeps the line, or the silence, of a section showing the same photos', () => {
    const after = [...before.slice(0, 3), clip('p9', 'outdoor', 'Sims Lake Park', 5), before[4]!];
    const sections = mergeShortSections(buildSections(after));
    const kept = standingLines(sections, after, standing);
    expect(kept.get(0)).toBe('A clubhouse porch and a pool behind it.');
    expect(kept.has(1)).toBe(true);
    expect(kept.get(1)).toBeNull();
    // the park's section holds a new photo: it is written again
    expect(kept.has(2)).toBe(false);
  });

  it('keeps a told line while its place plays, whichever picture of it', () => {
    const told = [
      { ...clip('g1', 'fitness', 'FitWit'), stop: 2 },
      { ...clip('h1', 'amenities', 'Oakhurst'), stop: 2 },
      { ...clip('s1', 'schools', 'Oakhurst Elementary'), stop: 5 },
    ];
    const sections = buildSections(told, undefined, true);
    // One line over a picture of the gym and one of the street.
    expect(sections.map((s) => [s.startClip, s.endClip])).toEqual([
      [0, 1],
      [2, 2],
    ]);
    const now = [{ ...told[0]!, photo_id: 'g2' }, told[1]!, told[2]!];
    const kept = standingLines(buildSections(now, undefined, true), now, {
      photoIds: told.map((c) => c.photo_id),
      stops: told.map((c) => c.stop),
      sections,
      segments: [{ index: 0, text: 'The lot parks bikes for Porchfest.' }],
      voice: 'Kore',
    });
    expect(kept.get(0)).toBe('The lot parks bikes for Porchfest.');
  });

  it('matches by the photos in order, not by the kind of place', () => {
    const after = [before[1]!, before[0]!, ...before.slice(2)];
    const kept = standingLines(mergeShortSections(buildSections(after)), after, standing);
    expect(kept.has(0)).toBe(false);
  });
});

describe('standingScriptOf', () => {
  it("reads the run's last plan, and nothing when it has no script", () => {
    const step = {
      shots: before,
      narration: { sections: sectionsBefore, segments: standing.segments, voice: 'Kore' },
    };
    expect(standingScriptOf(step)?.photoIds).toEqual(['a1', 'a2', 's1', 'p1', 'p2']);
    expect(standingScriptOf({ shots: before })).toBeUndefined();
    expect(standingScriptOf(null)).toBeUndefined();
  });
});

describe('runNarration with a standing script', () => {
  it('writes nothing, and calls nothing, when no section changed', async () => {
    const result = await runNarration(
      before,
      { communityName: 'Test', city: null, state: null },
      standing,
    );
    expect(result.ok).toBe(true);
    expect(result.kept).toBe(3);
    expect(result.voice).toBe('Kore');
    expect(result.segments.map((s) => s.text)).toEqual([
      'A clubhouse porch and a pool behind it.',
      'Sims Lake keeps a gazebo over still water.',
    ]);
  });
});

describe('buildNarrationPrompt with kept lines', () => {
  it('shows the standing lines and asks only for the others', () => {
    const sections = mergeShortSections(buildSections(before));
    const prompt = buildNarrationPrompt({
      communityName: 'Test',
      city: null,
      state: null,
      sections,
      kept: new Map([
        [0, 'A clubhouse porch and a pool behind it.'],
        [1, null],
      ]),
      unseenChains: [{ name: 'Publix', miles: 1.2 }],
    });
    expect(prompt).toContain('stays word for word: "A clubhouse porch and a pool behind it."');
    expect(prompt).toContain('stays silent');
    expect(prompt).toContain('THIS FILM IS BEING RE-CUT, NOT RE-WRITTEN');
    // the chains go in a line that is being written
    expect(prompt).toContain('Say them ONCE, in line 2');
  });

  it('is the full prompt when nothing is kept', () => {
    const prompt = buildNarrationPrompt({
      communityName: 'Test',
      city: null,
      state: null,
      sections: mergeShortSections(buildSections(before)),
    });
    expect(prompt).not.toContain('ALREADY SPOKEN');
    expect(prompt).not.toContain('RE-CUT');
  });
});
