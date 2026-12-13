import { describe, expect, it } from 'vitest';
import { HOLD_MS, groupShots, heldByOther, newSince } from './board-view';

describe('groupShots', () => {
  it('lays each spoken line over its shots, numbered from 1', () => {
    const groups = groupShots(5, [
      { text: 'One.', startClip: 0, endClip: 1 },
      { text: 'Two.', startClip: 2, endClip: 4 },
    ]);
    expect(groups).toEqual([
      { say: 'One.', from: 1, to: 2 },
      { say: 'Two.', from: 3, to: 5 },
    ]);
  });

  it('keeps shots no line covers, as groups with no words', () => {
    const groups = groupShots(6, [{ text: 'Middle.', startClip: 2, endClip: 3 }]);
    expect(groups).toEqual([
      { say: null, from: 1, to: 2 },
      { say: 'Middle.', from: 3, to: 4 },
      { say: null, from: 5, to: 6 },
    ]);
  });

  it('shows every shot once when the narration is missing or overlaps', () => {
    expect(groupShots(3, [])).toEqual([{ say: null, from: 1, to: 3 }]);
    const groups = groupShots(4, [
      { text: 'A', startClip: 0, endClip: 2 },
      { text: 'B', startClip: 1, endClip: 3 },
    ]);
    expect(groups.map((g) => [g.from, g.to])).toEqual([
      [1, 3],
      [4, 4],
    ]);
  });
});

describe('heldByOther', () => {
  const now = Date.parse('2026-12-13T06:00:00Z');
  const at = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();

  it('is free when nobody holds it, or I do', () => {
    expect(heldByOther({ held_by: null, held_at: null }, 'me', now)).toBe(false);
    expect(heldByOther({ held_by: 'me', held_at: at(1) }, 'me', now)).toBe(false);
  });

  it('is held by someone else until they leave it alone for the hold time', () => {
    expect(heldByOther({ held_by: 'vivian', held_at: at(5) }, 'me', now)).toBe(true);
    expect(heldByOther({ held_by: 'vivian', held_at: at(HOLD_MS / 60_000 + 1) }, 'me', now)).toBe(
      false,
    );
  });
});

describe('newSince', () => {
  it('marks what the last version did not show, and nothing on a first board', () => {
    expect([...newSince(['a', 'b', 'c'], ['a', 'x'])]).toEqual(['b', 'c']);
    expect(newSince(['a'], null).size).toBe(0);
  });
});
