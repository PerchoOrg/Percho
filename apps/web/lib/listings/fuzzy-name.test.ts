import { describe, expect, it } from 'vitest';
import { editDistance, fuzzyMatches, fuzzyNameDistance } from './fuzzy-name';

describe('editDistance', () => {
  it('counts inserts, deletes, substitutions and swaps', () => {
    expect(editDistance('harvest', 'harvest')).toBe(0);
    expect(editDistance('harvesr', 'harvest')).toBe(1);
    expect(editDistance('harvset', 'harvest')).toBe(1);
    expect(editDistance('harvst', 'harvest')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('fuzzyNameDistance', () => {
  it('finds the misspellings searched on 2026-12-03', () => {
    expect(fuzzyNameDistance('harvesr', 'Harvest Park')).toBe(1);
  });

  it('accepts a half-typed word against the start of a name word', () => {
    expect(fuzzyNameDistance('harve', 'Harvest Park')).toBe(0);
    expect(fuzzyNameDistance('alpharet', 'Alpharetta')).toBe(0);
    expect(fuzzyNameDistance('alphareta', 'Alpharetta')).toBe(1);
  });

  it('takes the first letter as typed and keeps short words tight', () => {
    expect(fuzzyNameDistance('milton', 'Millwater Crossing at Hamilton Mill')).toBeNull();
    expect(fuzzyNameDistance('golf', 'Governors Preserve')).toBeNull();
    expect(fuzzyNameDistance('home', 'Hemingway')).toBeNull();
    expect(fuzzyNameDistance('bellmore', 'Bellmoore Park')).toBe(1);
  });

  it('wants every query word near some name word', () => {
    expect(fuzzyNameDistance('harvest lake', 'Harvest Park')).toBeNull();
    expect(fuzzyNameDistance('windward', 'Harvest Park')).toBeNull();
  });

  it('matches one- and two-letter words exactly', () => {
    expect(fuzzyNameDistance('st ives', 'St. Ives Country Club')).toBe(0);
    expect(fuzzyNameDistance('sr ives', 'St. Ives Country Club')).toBeNull();
  });
});

describe('fuzzyMatches', () => {
  it('returns only the close names, nearest first', () => {
    const names = ['Harvest Park', 'Harbor Pointe', 'Windward', 'Harvest Grove'];
    expect(fuzzyMatches('harvst', names, (n) => n)).toEqual(['Harvest Grove', 'Harvest Park']);
    expect(fuzzyMatches('harvesr park', names, (n) => n)).toEqual(['Harvest Park']);
    expect(fuzzyMatches('harvesr grove', names, (n) => n)).toEqual(['Harvest Grove']);
  });
});
