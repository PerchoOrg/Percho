import { describe, expect, it } from 'vitest';
import { nameLike, namesPlace, withoutMetro } from './place-match';

const place = (name: string, city: string | null) => ({ name, city, state: 'GA' });

describe('nameLike', () => {
  it('lets anything stand between the words, so "st ives" finds "St. Ives"', () => {
    expect(nameLike('st ives')).toBe('%st%ives%');
    expect(nameLike('suwanee')).toBe('%suwanee%');
  });
});

describe('withoutMetro', () => {
  it('leaves the name of a metro area', () => {
    expect(withoutMetro('greater boston metro area')).toBe('greater boston');
    expect(withoutMetro('boston metro')).toBe('boston');
  });

  it('leaves a name that has the word in it', () => {
    for (const q of ['metro', 'metro area', 'metro acres', 'metropolitan townhomes'])
      expect(withoutMetro(q)).toBe(q);
  });
});

describe('namesPlace', () => {
  const riverWalk = place('River Walk', 'Johns Creek');

  it('takes a name’s words in order, or its city', () => {
    expect(namesPlace('st ives', place('St. Ives Country Club', 'Johns Creek'))).toBe(true);
    expect(namesPlace('johns cr', riverWalk)).toBe(true);
    expect(namesPlace('walk river', riverWalk)).toBe(false);
  });

  it('takes a name and its city together, however they are spaced', () => {
    for (const q of [
      'riverwalk',
      'riverwalk johns creek',
      'river walk johns creek ga',
      'johns creek riverwalk',
    ])
      expect(namesPlace(q, riverWalk), q).toBe(true);
    expect(namesPlace('riverwalk roswell', riverWalk)).toBe(false);
  });

  it('takes a city with its state', () => {
    expect(namesPlace('alpharetta ga', place('Alpharetta', null))).toBe(true);
    expect(namesPlace('alpharetta ga', place('Windward', 'Alpharetta'))).toBe(true);
  });

  it('does not run a few letters together across words', () => {
    // "rw" is in "riverwalk", but nobody typed "River Walk".
    expect(namesPlace('rwa', riverWalk)).toBe(false);
  });
});
