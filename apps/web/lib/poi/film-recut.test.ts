import { describe, expect, it } from 'vitest';
import { cutChanges, cutWithout, narrationEdits, narrationFor, stageOf } from './film-recut';

// Hillshire's grocery stretch, as it shipped: one line over three shots.
const clips = [
  { photo_id: 'a', poi_id: 'p1', poi_name: 'Reveille Cafe' },
  { photo_id: 'b', poi_id: 'p2', poi_name: 'Publix' },
  { photo_id: 'c', poi_id: 'p3', poi_name: 'Wilkes Meat Market' },
  { photo_id: 'd', poi_id: 'p4', poi_name: 'Greens Corners Shopping Center' },
  { photo_id: 'e', poi_id: 'p5', poi_name: 'The UPS Store' },
  { photo_id: 'f', poi_id: 'p5', poi_name: 'The UPS Store' },
];
const segments = [
  { text: 'Reveille Cafe hosts breakfast.', startClip: 0, endClip: 0 },
  {
    text: 'Publix, Wilkes Meat Market, and Greens Corners supply groceries.',
    startClip: 1,
    endClip: 3,
  },
  { text: 'The UPS Store keeps errands simple.', startClip: 4, endClip: 5 },
];

describe('cutWithout', () => {
  it('takes the shot out and leaves the rest in order', () => {
    const { clips: next, to } = cutWithout(clips, new Set(['d']));
    expect(next.map((c) => c.photo_id)).toEqual(['a', 'b', 'c', 'e', 'f']);
    expect(next.map((c) => c.sort_order)).toEqual([0, 1, 2, 3, 4]);
    expect(to).toEqual([0, 1, 2, -1, 3, 4]);
  });
});

describe('narrationEdits', () => {
  it('asks for the line over a removed place to stop naming it', () => {
    const { to } = cutWithout(clips, new Set(['d']));
    expect(narrationEdits(segments, clips, to)).toEqual([
      { at: 1, drop: false, without: ['Greens Corners Shopping Center'] },
    ]);
  });

  it('leaves a line alone when the place still has a shot under it', () => {
    const { to } = cutWithout(clips, new Set(['e']));
    expect(narrationEdits(segments, clips, to)).toEqual([]);
  });

  it('drops a line with no shot left', () => {
    const { to } = cutWithout(clips, new Set(['a']));
    expect(narrationEdits(segments, clips, to)).toEqual([{ at: 0, drop: true }]);
  });
});

describe('narrationFor', () => {
  it('moves every later line down and takes the rewritten words', () => {
    const { to } = cutWithout(clips, new Set(['d']));
    const edits = narrationEdits(segments, clips, to);
    const next = narrationFor(
      segments,
      to,
      edits,
      new Map([[1, 'Publix and Wilkes Meat Market supply groceries.']]),
    );
    expect(next.map((s) => [s.startClip, s.endClip])).toEqual([
      [0, 0],
      [1, 2],
      [3, 4],
    ]);
    expect(next[1]?.text).toBe('Publix and Wilkes Meat Market supply groceries.');
    expect(next[1]?.words).toBe(7);
  });

  it('keeps the old words when no rewrite came back', () => {
    const { to } = cutWithout(clips, new Set(['d']));
    const next = narrationFor(segments, to, narrationEdits(segments, clips, to), new Map());
    expect(next[1]?.text).toBe(segments[1]?.text);
  });

  it('starts a line on its next shot when its first is gone, and drops an emptied one', () => {
    const { to } = cutWithout(clips, new Set(['a', 'b']));
    const next = narrationFor(segments, to, narrationEdits(segments, clips, to), new Map());
    expect(next).toHaveLength(2);
    expect([next[0]?.startClip, next[0]?.endClip]).toEqual([0, 1]);
  });
});

describe('cutChanges', () => {
  it('is a cut that shows a deleted or a re-framed photo', () => {
    expect(cutChanges(clips, new Set(['d']), new Set())).toBe(true);
    expect(cutChanges(clips, new Set(), new Set(['a']))).toBe(true);
  });
  it('is not a cut none of whose photos was ruled on', () => {
    expect(cutChanges(clips, new Set(['x']), new Set(['y']))).toBe(false);
  });
});

describe('stageOf', () => {
  it('is rendering while any cut waits for its clips', () => {
    expect(stageOf(['held', 'held'], false)).toBe('rendering');
  });
  it('lets the furthest cut speak once they are released', () => {
    expect(stageOf(['pending', 'pending'], false)).toBe('queued');
    expect(stageOf(['pending', 'processing'], false)).toBe('assembling');
  });
  it('is failed only when nothing is on its way', () => {
    expect(stageOf([], true)).toBe('failed');
    expect(stageOf(['pending'], true)).toBe('queued');
    expect(stageOf([], false)).toBe('idle');
  });
});
