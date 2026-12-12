import { describe, expect, it } from 'vitest';
import { pinsFromModel } from './map-pins';

describe('pinsFromModel', () => {
  it("keeps Woodstock's two pins as the model gave them", () => {
    expect(pinsFromModel([[692, 427, 829, 489]])).toEqual([[692, 427, 829, 489]]);
    expect(pinsFromModel([[659.4, 487, 762, 528.6]])).toEqual([[659, 487, 762, 529]]);
  });

  it('reads no pins from nothing, or from anything malformed', () => {
    expect(pinsFromModel(undefined)).toEqual([]);
    expect(pinsFromModel([])).toEqual([]);
    expect(pinsFromModel([[1, 2, 3]])).toEqual([]);
    expect(pinsFromModel([['1', 2, 3, 4]])).toEqual([]);
    expect(pinsFromModel([[100, 100, 50, 150]])).toEqual([]);
    expect(pinsFromModel([[0, 0, 1200, 50]])).toEqual([]);
  });

  it('takes a box over a fifth of the frame for no pin', () => {
    expect(pinsFromModel([[100, 100, 400, 150]])).toEqual([]);
  });

  it('keeps at most four', () => {
    const box = [10, 10, 40, 30];
    expect(pinsFromModel([box, box, box, box, box])).toHaveLength(4);
  });
});
