import { describe, expect, it } from 'vitest';
import { WORDS } from './words';

describe('the page’s words', () => {
  it('counts and names in English', () => {
    expect(WORDS.homesFit(1, 0)).toBe('1 home for sale that fits');
    expect(WORDS.homesFit(5, 2)).toBe('5 for sale that fit · 2 new');
    expect(WORDS.shortlistCount(3, 2, 1)).toBe('3 liked · 2 maybe · 1 not for us');
    expect(WORDS.send('Vivian')).toBe('Send my shortlist to Vivian');
  });

  it('writes a film’s length as a player does', () => {
    expect(WORDS.filmLength(61.6)).toBe('1:02');
    expect(WORDS.filmLength(59.6)).toBe('1:00');
    expect(WORDS.filmLength(48)).toBe('0:48');
    expect(WORDS.filmLength(127)).toBe('2:07');
  });

  it('has no Chinese left in it', () => {
    expect(JSON.stringify(WORDS)).not.toMatch(/[\u4e00-\u9fff]/);
  });
});
