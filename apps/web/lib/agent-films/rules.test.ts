import { describe, expect, it } from 'vitest';
import {
  INSIDE_RADIUS_M,
  MIN_ITEMS,
  canPublish,
  circleBoundary,
  filmLine,
  isInside,
  missing,
  nameScore,
  pickPlace,
  remakeState,
  sameName,
  scoreArea,
} from './rules';

describe('pickPlace', () => {
  it('names the community most located items match', () => {
    const v = pickPlace([
      { communityId: 'a' },
      { communityId: 'b' },
      { communityId: 'b' },
      { communityId: null },
    ]);
    expect(v).toEqual({ communityId: 'b', count: 2, located: 4 });
  });

  it('breaks a tie toward the community met first', () => {
    expect(pickPlace([{ communityId: 'a' }, { communityId: 'b' }])?.communityId).toBe('a');
  });

  it('names nobody when nothing matched', () => {
    expect(pickPlace([{ communityId: null }])).toBeNull();
    expect(pickPlace([])).toBeNull();
  });
});

describe('isInside', () => {
  const point = { lat: 34.05, lng: -84.07 };
  // ~111 m per 0.001° of latitude.
  const near = { lat: 34.05 + (INSIDE_RADIUS_M - 50) / 111_000, lng: -84.07 };
  const far = { lat: 34.05 + (INSIDE_RADIUS_M + 100) / 111_000, lng: -84.07 };

  it('is inside when the matcher named the film’s community', () => {
    expect(
      isInside({ matchedCommunityId: 'c', filmCommunityId: 'c', item: far, communityPoint: point }),
    ).toBe(true);
  });

  it('falls back to distance from the community’s point', () => {
    const base = { matchedCommunityId: null, filmCommunityId: 'c', communityPoint: point };
    expect(isInside({ ...base, item: near })).toBe(true);
    expect(isInside({ ...base, item: far })).toBe(false);
  });

  it('is not inside with no location to measure', () => {
    expect(
      isInside({
        matchedCommunityId: null,
        filmCommunityId: 'c',
        item: null,
        communityPoint: point,
      }),
    ).toBe(false);
    expect(
      isInside({ matchedCommunityId: 'x', filmCommunityId: 'c', item: near, communityPoint: null }),
    ).toBe(false);
  });
});

describe('missing', () => {
  it('asks for a photo or video when there is none', () => {
    expect(missing({ usable: 0, located: 0, inside: 0 }, 'Edinburgh')).toBe(
      'Add a photo or video to create a spotlight',
    );
  });

  it('takes one item, a photo or a video, as enough', () => {
    expect(missing({ usable: 1, located: 1, inside: 1 }, 'Edinburgh')).toBeNull();
  });

  it('asks for one photo from inside when every located item is outside', () => {
    expect(missing({ usable: MIN_ITEMS, located: 5, inside: 0 }, 'Edinburgh')).toBe(
      'Add one photo taken inside Edinburgh',
    );
  });

  it('lets unlocated material through — Percho checks it by eye', () => {
    expect(missing({ usable: MIN_ITEMS, located: 0, inside: 0 }, 'Edinburgh')).toBeNull();
    expect(missing({ usable: MIN_ITEMS, located: 3, inside: 1 }, 'Edinburgh')).toBeNull();
  });
});

describe('filmLine', () => {
  const enough = { usable: MIN_ITEMS, located: 5, inside: 2 };

  it('says what a draft still needs, or that it is ready', () => {
    expect(filmLine('draft', { usable: 0, located: 0, inside: 0 }, 'X', null)).toEqual({
      state: 'needs_material',
      detail: 'Add a photo or video to create a spotlight',
    });
    expect(filmLine('draft', enough, 'X', null).detail).toBe('Ready — tap to ask for your film');
  });

  it('gives a refused film its reason, and a default when there is none', () => {
    expect(filmLine('rejected', enough, 'X', 'Every photo shows a single home')).toEqual({
      state: 'not_published',
      detail: 'Every photo shows a single home',
    });
    expect(filmLine('rejected', enough, 'X', null).detail).toBe('Percho could not publish it');
  });

  it('maps submitted and live', () => {
    expect(filmLine('submitted', enough, 'X', null).state).toBe('checking');
    expect(filmLine('live', enough, 'X', null).state).toBe('live');
  });
});

describe('remakeState', () => {
  const cut = '2026-11-29T08:00:00Z';
  const item = (at: string, status = 'uploaded') => ({ status, created_at: at });

  it('offers a new version only for usable material newer than the cut', () => {
    expect(remakeState(cut, [item('2026-11-29T07:00:00Z')], null)).toEqual({
      newItems: 0,
      state: 'none',
    });
    expect(
      remakeState(
        cut,
        [
          item('2026-11-29T09:00:00Z'),
          item('2026-11-29T09:01:00Z', 'uploading'),
          item('2026-11-29T09:02:00Z', 'not_used'),
        ],
        null,
      ),
    ).toEqual({ newItems: 1, state: 'available' });
  });

  it('is requested once asked after the cut, and nothing before a first cut', () => {
    const media = [item('2026-11-29T09:00:00Z')];
    expect(remakeState(cut, media, '2026-11-29T09:30:00Z').state).toBe('requested');
    expect(remakeState(cut, media, '2026-11-29T07:30:00Z').state).toBe('available');
    expect(remakeState(null, media, null)).toEqual({ newItems: 0, state: 'none' });
  });
});

describe('nameScore', () => {
  it("reads the agent's spelling against ours", () => {
    expect(nameScore('St Ives', 'St. Ives Country Club')).toBe(1);
    expect(nameScore('Saint Ives', 'St. Ives Country Club')).toBe(1);
    expect(nameScore('the Windermere neighborhood', 'Windermere')).toBe(1);
    expect(nameScore('Windermere', 'Winder Park')).toBe(0);
    expect(nameScore('Brookstone Lakes', 'Brookstone')).toBe(0.5);
  });
});

describe('sameName', () => {
  it('is the same name whatever the case and punctuation', () => {
    expect(sameName('waterside', 'Waterside')).toBe(true);
    expect(sameName('Saint Ives', 'St. Ives')).toBe(true);
  });

  it('is not a name that only contains it, or is contained', () => {
    expect(sameName('St Ives', 'St. Ives Country Club')).toBe(false);
    expect(sameName('Village at Waterside', 'Waterside')).toBe(false);
    expect(sameName('Hidden Creek', 'Abbotts Bridge')).toBe(false);
  });
});

describe('scoreArea', () => {
  const c = (id: string, name: string, overlap: number) => ({ id, name, overlap, distance_m: 0 });

  it('takes a matching name beside the circle, even with no overlap', () => {
    expect(
      scoreArea('St Ives', [c('a', 'Abbotts Bridge', 1), c('b', 'St. Ives Country Club', 0)])?.id,
    ).toBe('b');
  });

  it('takes the subdivision under a well-placed circle when the name half-matches', () => {
    expect(scoreArea('Brookstone Lakes', [c('a', 'Brookstone', 0.9)])?.id).toBe('a');
  });

  it('prefers the exact name to a longer one that contains it', () => {
    expect(
      scoreArea('Windermere', [
        c('a', 'Orchards Muirfield at Windermere', 1),
        c('b', 'Windermere', 0.67),
      ])?.id,
    ).toBe('b');
  });

  it('is a new place when neither the name nor the circle says which', () => {
    expect(scoreArea('Hidden Creek', [c('a', 'Abbotts Bridge', 0.9)])).toBeNull();
    expect(scoreArea('Hidden Creek', [])).toBeNull();
  });
});

describe('circleBoundary', () => {
  it('closes a ring of 32 sides around the pin', () => {
    const ring = circleBoundary(34, -84.2, 500).coordinates[0] ?? [];
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    expect(ring[8]?.[1]).toBeCloseTo(34 + 500 / 111_320, 4);
  });
});

describe('filmLine — switched off', () => {
  it('reads Off for a live Spotlight its agent switched off, and nothing else changes', () => {
    const m = { usable: 6, located: 6, inside: 6 };
    expect(filmLine('live', m, 'X', null, false).state).toBe('off');
    expect(filmLine('live', m, 'X', null).state).toBe('live');
    expect(filmLine('submitted', m, 'X', null, false).state).toBe('checking');
  });
});

describe('canPublish', () => {
  it('takes a submitted Spotlight whose film is made, and nothing else', () => {
    expect(canPublish('submitted', true)).toBe(true);
    expect(canPublish('submitted', false)).toBe(false);
    expect(canPublish('draft', true)).toBe(false);
    expect(canPublish('live', true)).toBe(false);
    expect(canPublish('rejected', true)).toBe(false);
  });
});
