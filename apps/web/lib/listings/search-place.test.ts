import { describe, expect, it } from 'vitest';
import { pickSearchPlace, projectCandidates } from './search-place';

const row = (id: string, name: string, city: string | null = 'Roswell') => ({ id, name, city });

describe('pickSearchPlace', () => {
  it('names a city when the words equal a community city, even if names contain them', () => {
    expect(
      pickSearchPlace('roswell', [{ city: 'Roswell' }], [row('a', 'Enclave at East Roswell')]),
    ).toEqual({ kind: 'city', name: 'Roswell' });
  });

  it('binds the one community a single match means', () => {
    expect(pickSearchPlace('wild timber', [], [row('w', 'Wild Timber', 'Sugar Hill')])).toEqual({
      kind: 'community',
      name: 'Wild Timber',
      city: 'Sugar Hill',
      communityId: 'w',
    });
  });

  it('binds an exact name among several matches', () => {
    expect(
      pickSearchPlace('oakhurst', [], [row('a', 'Oakhurst'), row('b', 'Oakhurst Glen')]),
    ).toMatchObject({ kind: 'community', communityId: 'a' });
  });

  it('knows the kind but not the place when several communities match', () => {
    expect(
      pickSearchPlace('oak', [], [row('a', 'Oak Crossing'), row('b', 'Post Oak Manor')]),
    ).toEqual({ kind: 'community' });
  });

  it('does not bind when two communities share the exact name', () => {
    expect(
      pickSearchPlace('braelinn', [], [row('a', 'Braelinn'), row('b', 'Braelinn', 'Atlanta')]),
    ).toEqual({ kind: 'community' });
  });

  it('says where the place is, when the table does', () => {
    const at = { state: 'GA', lat: 34.2, lng: -84.1 };
    expect(
      pickSearchPlace('wild timber', [], [{ ...row('w', 'Wild Timber', 'Cumming'), ...at }]),
    ).toEqual({
      kind: 'community',
      name: 'Wild Timber',
      city: 'Cumming',
      communityId: 'w',
      ...at,
    });
    expect(pickSearchPlace('roswell', [{ city: 'Roswell', ...at }], [])).toEqual({
      kind: 'city',
      name: 'Roswell',
      ...at,
    });
  });

  it('is null when nothing matches', () => {
    expect(pickSearchPlace('zzqx', [], [])).toBeNull();
  });
  it('matches a name across the punctuation the search fold removed', () => {
    expect(
      pickSearchPlace(
        'st ives',
        [],
        [row('s', 'St. Ives', 'Johns Creek'), row('t', 'St. Ives Lake')],
      ),
    ).toMatchObject({ kind: 'community', communityId: 's' });
  });
});

describe('projectCandidates', () => {
  it('keeps the point when there is one and marks the filmed community', () => {
    expect(
      projectCandidates(
        [
          {
            id: 'a',
            name: 'River Walk',
            city: 'Peachtree Corners',
            lat: 33.98,
            lng: -84.2,
          },
          { id: 'b', name: 'Riverwalk', city: null, lat: null, lng: -84.2 },
        ],
        new Map([['a', 'river-walk']]),
      ),
    ).toEqual([
      {
        id: 'a',
        name: 'River Walk',
        city: 'Peachtree Corners',
        lat: 33.98,
        lng: -84.2,
        slug: 'river-walk',
      },
      { id: 'b', name: 'Riverwalk' },
    ]);
  });
});
