import type { NamedPlace } from '@/lib/listings/place-match';
import { describe, expect, it } from 'vitest';
import { answerFromFilms, answerFromPlace } from './search-answers';

const filmed: NamedPlace[] = [
  { name: 'Tucker', city: null, state: 'GA' },
  { name: 'St. Ives Country Club', city: 'Johns Creek', state: 'GA' },
  { name: 'River Walk', city: 'Johns Creek', state: 'GA' },
  { name: 'Harvest Park', city: 'Suwanee', state: 'GA' },
];
const noBoard = () => null;

describe('answerFromFilms', () => {
  it('finds what the search finds: a name’s words in order, or a city', () => {
    expect(answerFromFilms('tucker', filmed)).toEqual({ kind: 'found', name: 'Tucker' });
    expect(answerFromFilms('st ives', filmed)).toEqual({
      kind: 'found',
      name: 'St. Ives Country Club',
    });
    expect(answerFromFilms('suwanee', filmed)).toEqual({ kind: 'found', name: 'Suwanee' });
    expect(answerFromFilms('riverwalk johns creek', filmed)).toEqual({
      kind: 'found',
      name: 'River Walk',
    });
  });

  it('knows an address and a listing number, and leaves the rest to the table', () => {
    expect(answerFromFilms('914 meadow club court', filmed)).toEqual({ kind: 'address' });
    expect(answerFromFilms('7866306', filmed)).toEqual({ kind: 'listing_number' });
    expect(answerFromFilms('manning on the square', filmed)).toBeNull();
  });
});

describe('answerFromPlace', () => {
  it('names the place without a film, with its open board', () => {
    const place = {
      kind: 'community' as const,
      name: 'Manning on the Square',
      city: 'Alpharetta',
      communityId: 'm',
    };
    const board = { id: 'b', state: 'review' };
    expect(
      answerFromPlace('manning on the square', place, 0, filmed, (p) =>
        p.communityId === 'm' ? board : null,
      ),
    ).toEqual({
      kind: 'no_film',
      what: 'community',
      name: 'Manning on the Square · Alpharetta',
      board,
    });
  });

  it('tells several places, a school, a misspelling and nothing apart', () => {
    expect(answerFromPlace('oak', { kind: 'community' }, 4, filmed, noBoard).kind).toBe('several');
    expect(answerFromPlace('lambert high', null, 1, filmed, noBoard).kind).toBe('school');
    expect(answerFromPlace('harvesr', null, 0, filmed, noBoard)).toEqual({
      kind: 'near',
      name: 'Harvest Park · Suwanee',
    });
    expect(answerFromPlace('zzqx', null, 0, filmed, noBoard).kind).toBe('unknown');
  });
});
