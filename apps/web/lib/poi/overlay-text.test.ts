import { describe, expect, it } from 'vitest';
import { textFromModel } from './overlay-text';

describe('textFromModel', () => {
  it("keeps West Jackson Middle's headline, address and logos as given", () => {
    const blocks = [
      [600, 330, 640, 670],
      [650, 20, 860, 980],
      [890, 10, 950, 990],
      [20, 15, 140, 290],
      [20, 830, 145, 970],
    ];
    expect(textFromModel(blocks)).toEqual(blocks);
  });

  it('reads nothing from nothing, or from anything malformed', () => {
    expect(textFromModel(undefined)).toEqual([]);
    expect(textFromModel([])).toEqual([]);
    expect(textFromModel([[1, 2, 3]])).toEqual([]);
    expect(textFromModel([['1', 2, 3, 4]])).toEqual([]);
    expect(textFromModel([[100, 100, 50, 150]])).toEqual([]);
    expect(textFromModel([[0, 0, 1200, 50]])).toEqual([]);
  });

  it('keeps at most six blocks', () => {
    const box = [10, 10, 60, 60];
    expect(textFromModel(Array.from({ length: 9 }, () => box))).toHaveLength(6);
  });
});
