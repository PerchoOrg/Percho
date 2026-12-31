import { describe, expect, it } from 'vitest';
import { communityShareLine } from './community-line';

const fact = (line: string, tier?: 'perk' | 'know' | 'heads_up', rank?: number) => ({
  line,
  why: 'Because.',
  source: 'material',
  ...(tier ? { tier } : {}),
  ...(rank === undefined ? {} : { rank }),
});
const windward = { name: 'Windward', where: 'Alpharetta, GA', hasFilm: true };

describe('communityShareLine', () => {
  it('says the first two Perks, in the order the page draws them', () => {
    const facts = {
      good: [
        fact('Rent an electric pontoon on the lake', 'perk', 3),
        fact('Launch your own boat at a gated ramp', 'perk', 1),
        fact('Paddle and fish without a lakefront home', 'perk', 0),
      ],
      watch: [fact('The dam road closes in 2027', 'know', 0)],
    };
    expect(communityShareLine({ ...windward, facts })).toBe(
      'Paddle and fish without a lakefront home. Launch your own boat at a gated ramp.',
    );
  });

  it('says one where there is one', () => {
    const facts = { good: [fact('Swim all year indoors', 'perk', 0)], watch: [] };
    expect(communityShareLine({ ...windward, facts })).toBe('Swim all year indoors.');
  });

  it('never puts a drawback on the card: without a Perk the plain line stays', () => {
    const plain =
      'Watch the tour of Windward in Alpharetta, GA, with its schools, home prices and what is nearby.';
    const facts = { good: [], watch: [fact('Planes pass low overhead', 'heads_up', 0)] };
    expect(communityShareLine({ ...windward, facts })).toBe(plain);
    expect(communityShareLine({ ...windward, facts: null })).toBe(plain);
    expect(communityShareLine({ ...windward, facts: undefined, hasFilm: false })).toBe(
      'See Windward in Alpharetta, GA, with its schools, home prices and what is nearby.',
    );
  });
});
