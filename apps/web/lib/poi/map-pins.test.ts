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

  it("keeps a listing's tall teardrop — Old Town Suwanee's three aerials", () => {
    expect(pinsFromModel([[612, 617, 831, 712]])).toEqual([[612, 617, 831, 712]]);
    expect(pinsFromModel([[622, 276, 868, 385]])).toEqual([[622, 276, 868, 385]]);
    expect(pinsFromModel([[423, 498, 638, 592]])).toEqual([[423, 498, 638, 592]]);
  });

  it('takes a box over three tenths of the frame tall, or a fifth wide, for no pin', () => {
    expect(pinsFromModel([[100, 100, 420, 150]])).toEqual([]);
    expect(pinsFromModel([[100, 100, 250, 320]])).toEqual([]);
  });

  it('keeps at most four', () => {
    const box = [10, 10, 40, 30];
    expect(pinsFromModel([box, box, box, box, box])).toHaveLength(4);
  });
});
