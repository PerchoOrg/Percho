import { describe, expect, it } from 'vitest';
import {
  type Mark,
  markWords,
  marksBody,
  nextMark,
  packMarks,
  tally,
  toLookAt,
  unpackMarks,
} from './photo-marks';

const bad: Mark = { reason: 'Other: the photo', note: null };
const off: Mark = { reason: 'Other: not for this film', note: null };
const blurry: Mark = { reason: 'Blurry', note: null };

describe('marking a page of photos', () => {
  it('goes round with each tap: bad, not in this film, clear', () => {
    expect(nextMark(undefined)).toEqual(bad);
    expect(nextMark(bad)).toEqual(off);
    expect(nextMark(off)).toBeNull();
    expect(nextMark(blurry)).toBeNull();
  });

  it('names a mark in short', () => {
    expect(markWords(bad)).toBe('Bad photo');
    expect(markWords(off)).toBe('Not in this film');
    expect(markWords(blurry)).toBe('Blurry');
    expect(markWords({ ...bad, note: 'a fence across it' })).toBe('a fence across it');
  });

  it('shows what nobody has looked at, and everything where that is nothing or unknown', () => {
    const shots = [
      { n: 1, fresh: false },
      { n: 2, fresh: true },
    ];
    expect(toLookAt(shots).map((s) => s.n)).toEqual([2]);
    expect(toLookAt(shots.map((s) => ({ ...s, fresh: false })))).toHaveLength(2);
  });

  it('counts a page: photos by kind, boards by what will be done with them', () => {
    expect(
      tally([
        new Map([
          [1, bad],
          [4, off],
        ]),
        new Map(),
        new Map([[2, blurry]]),
      ]),
    ).toEqual({ bad: 2, off: 1, clean: 1, marked: 2 });
  });

  it('writes marks for the API, and keeps them in the browser and reads them back', () => {
    const marks = new Map([
      [
        'board-1',
        new Map([
          [3, bad],
          [7, blurry],
        ]),
      ],
      ['board-2', new Map<number, Mark>()],
    ]);
    expect(marksBody(marks.get('board-1') ?? new Map())).toEqual([
      { position: 3, ...bad },
      { position: 7, ...blurry },
    ]);
    const back = unpackMarks(packMarks(marks));
    expect([...back.keys()]).toEqual(['board-1']);
    expect(back.get('board-1')?.get(7)).toEqual(blurry);
  });

  it('reads nothing from what it did not write', () => {
    expect(unpackMarks(null).size).toBe(0);
    expect(unpackMarks('{').size).toBe(0);
    expect(unpackMarks('{"a":1}').size).toBe(0);
    expect(unpackMarks('[["b",[[1,{"reason":"Nonsense"}]]],3]').size).toBe(0);
  });
});
