import { bindsEveryCity } from '@/lib/cities/photo-verdict';
import { describe, expect, it } from 'vitest';
import { SIGNED_REFUSAL, signedFromModel, textFromModel } from './overlay-text';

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

describe('signedFromModel (phase1594)', () => {
  it('keeps the words of the mark, as they are read', () => {
    expect(signedFromModel('© 2021 Spiff Carner', 'Lazy Labrador')).toBe('© 2021 Spiff Carner');
    expect(signedFromModel('  Kennedy Jenkins ', null)).toBe('Kennedy Jenkins');
  });

  it('reads no mark from null, from the word for it, or from anything else', () => {
    for (const none of [null, undefined, '', ' ', 'null', 'None', false, ['x']]) {
      expect(signedFromModel(none, null)).toBeNull();
    }
  });

  it("does not take a phone's own stamp for a name, unless a name is in it", () => {
    for (const stamp of [
      'Galaxy S24',
      'Galaxy A13 5G',
      'Galaxy Z Fold5',
      'shot on moto g stylus',
      'Shot on OnePlus | HASSELBLAD',
    ]) {
      expect(signedFromModel(stamp, 'South Cobb Regional Library')).toBeNull();
    }
    for (const named of ["Donnette's Galaxy S25", 'Shot on OnePlus By j,s,a,b', 'Galaxy Roofing']) {
      expect(signedFromModel(named, 'Conyers Tennis')).toBe(named);
    }
  });

  it("does not take the place's own name for another firm's", () => {
    expect(signedFromModel('@building.140', 'Building 140')).toBeNull();
    expect(signedFromModel('The Heretic', 'The Heretic Atlanta')).toBeNull();
    expect(signedFromModel('Marietta.com', 'Marietta High School')).toBe('Marietta.com');
    expect(signedFromModel('MLS', 'Lakeside Preserve Community')).toBe('MLS');
  });

  it('is refused at every level', () => {
    expect(bindsEveryCity(SIGNED_REFUSAL)).toBe(true);
  });
});
