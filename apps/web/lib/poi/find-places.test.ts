import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchText = vi.fn();
const searchTextIds = vi.fn();
const getPlaceDetails = vi.fn();
vi.mock('./google-places', () => ({
  searchText: (...a: unknown[]) => searchText(...a),
  searchTextIds: (...a: unknown[]) => searchTextIds(...a),
  getPlaceDetails: (...a: unknown[]) => getPlaceDetails(...a),
}));
const { findPlaces } = await import('./find-places');

const place = (id: string, name = id) => ({
  id,
  displayName: { text: name },
  types: ['park'],
  location: { latitude: 34, longitude: -84 },
});

/** The library: rows by number, and which of them we hold a photo of. */
function library(rows: Array<{ id: string; raw_place: unknown }>, pictured: string[]) {
  return {
    from: (table: string) => ({
      select: () =>
        table === 'pois'
          ? {
              in: async (_c: string, ids: string[]) => ({
                data: rows
                  .filter((r) => ids.includes(r.id))
                  .map((r) => ({ id: r.id, google_place_id: r.id, raw_place: r.raw_place })),
                error: null,
              }),
            }
          : {
              eq: (_c: string, id: string) => ({
                limit: async () => ({
                  data: pictured
                    .filter((p) => p === id)
                    .map(() => ({ source: 'google_places', status: 'pending' })),
                  error: null,
                }),
              }),
            },
    }),
  } as unknown as Parameters<typeof findPlaces>[0];
}

beforeEach(() => {
  for (const f of [searchText, searchTextIds, getPlaceDetails]) f.mockReset();
  searchText.mockResolvedValue([place('searched')]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('findPlaces — the number first', () => {
  it('buys nothing for a place we hold with a photo', async () => {
    searchTextIds.mockResolvedValue(['a', 'b']);
    const got = await findPlaces(library([{ id: 'a', raw_place: place('a') }], ['a']), 'A, GA');
    expect(got.map((p) => p.id)).toEqual(['a']);
    expect(getPlaceDetails).not.toHaveBeenCalled();
    expect(searchText).not.toHaveBeenCalled();
  });

  it('buys one we do not hold, or hold without a photo, by its number', async () => {
    searchTextIds.mockResolvedValue(['a']);
    getPlaceDetails.mockResolvedValue(place('a'));
    for (const sb of [library([], []), library([{ id: 'a', raw_place: place('a') }], [])]) {
      expect((await findPlaces(sb, 'A, GA')).map((p) => p.id)).toEqual(['a']);
    }
    expect(getPlaceDetails).toHaveBeenCalledTimes(2);
    expect(searchText).not.toHaveBeenCalled();
  });

  it('holds a place a film tops up only with as many photos as it would fetch', async () => {
    searchTextIds.mockResolvedValue(['a']);
    getPlaceDetails.mockResolvedValue(place('a'));
    const photos = Array.from({ length: 8 }, (_, i) => ({ name: `p${i}` }));
    const row = { id: 'a', raw_place: { ...place('a'), photos } };
    await findPlaces(library([row], ['a', 'a']), 'A, GA', undefined, { photos: 5 });
    expect(getPlaceDetails).toHaveBeenCalledTimes(1);
    await findPlaces(library([row], ['a', 'a', 'a', 'a', 'a']), 'A, GA', undefined, { photos: 5 });
    expect(getPlaceDetails).toHaveBeenCalledTimes(1);
  });

  it('searches as before when the number does not answer', async () => {
    const sb = library([], []);
    searchTextIds.mockRejectedValueOnce(new Error('403'));
    expect((await findPlaces(sb, 'A')).map((p) => p.id)).toEqual(['searched']);
    searchTextIds.mockResolvedValueOnce([]);
    expect((await findPlaces(sb, 'A')).map((p) => p.id)).toEqual(['searched']);
    searchTextIds.mockResolvedValueOnce(['gone']);
    getPlaceDetails.mockResolvedValueOnce(null);
    expect((await findPlaces(sb, 'A')).map((p) => p.id)).toEqual(['searched']);
    expect(searchText).toHaveBeenCalledTimes(3);
  });
});

describe('findPlaces — several answers read', () => {
  const uses = (p: { displayName?: { text?: string } }) =>
    /windward/i.test(p.displayName?.text ?? '');

  it('is free when every answer is held or already read, and needs a photo only of one it would use', async () => {
    searchTextIds.mockResolvedValue(['a', 'b']);
    const sb = library([{ id: 'a', raw_place: place('a', 'Kroger') }], []);
    const seen = new Map([['b', place('b', 'Windward Pool')]]);
    const got = await findPlaces(sb, 'Windward', undefined, { want: 5, uses, seen });
    expect(got.map((p) => p.id)).toEqual(['a', 'b']);
    expect(getPlaceDetails).not.toHaveBeenCalled();
    expect(searchText).not.toHaveBeenCalled();
  });

  it('searches once rather than buy two by number, and remembers what it read', async () => {
    searchTextIds.mockResolvedValue(['a', 'b']);
    searchText.mockResolvedValue([place('a'), place('b')]);
    const seen = new Map();
    await findPlaces(library([], []), 'Windward', undefined, { want: 5, uses, seen });
    expect(searchText).toHaveBeenCalledTimes(1);
    expect(getPlaceDetails).not.toHaveBeenCalled();
    await findPlaces(library([], []), 'Windward pool', undefined, { want: 5, uses, seen });
    expect(searchText).toHaveBeenCalledTimes(1);
  });
});
