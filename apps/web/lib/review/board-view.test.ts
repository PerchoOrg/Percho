import { describe, expect, it } from 'vitest';
import {
  HOLD_MS,
  MARK_REASONS,
  REASON_HINTS,
  groupShots,
  heldByOther,
  isPhotoProblem,
  needsNote,
  newSince,
} from './board-view';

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

describe('the two kinds of reason', () => {
  it('puts a photo that is wrong in itself out everywhere, one not right here only here', () => {
    for (const r of [
      'Blurry',
      'Words or pins on it',
      'People close up',
      'Sign, not the place',
      'Close-up or goods',
      'Not this place',
      'Other: the photo',
    ]) {
      expect(isPhotoProblem(r)).toBe(true);
    }
    for (const r of ['Same scene twice', 'Other: not for this film']) {
      expect(isPhotoProblem(r)).toBe(false);
    }
  });

  it('sorts the reasons added in phase1269 into his two kinds, each with what it covers', () => {
    for (const r of [
      'Something in the way',
      'Mostly road or parking lot',
      'Tells a buyer nothing',
      'A single home',
    ]) {
      expect(isPhotoProblem(r)).toBe(true);
    }
    for (const r of ['Not what the line says', 'One too many of these']) {
      expect(isPhotoProblem(r)).toBe(false);
    }
    expect(MARK_REASONS.filter((r) => !needsNote(r) && !REASON_HINTS[r])).toEqual([]);
  });

  it('reads the old one-word Other as not a photo problem, and asks a note of both Others', () => {
    expect(isPhotoProblem('Other')).toBe(false);
    expect(MARK_REASONS.filter(needsNote)).toEqual([
      'Other: the photo',
      'Other: not for this film',
    ]);
  });
});
