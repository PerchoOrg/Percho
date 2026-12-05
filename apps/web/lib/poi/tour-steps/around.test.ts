import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));
vi.mock('@/lib/poi/poi-actions-core', () => ({ fetchPhotosForPoi: async () => ({}) }));
const { parsePlaceNotes, pickAround } = await import('./around');

const center = { lat: 34.1069, lng: -84.2628 };
const place = (id: string, primaryType: string, extra: Record<string, unknown> = {}) => ({
  id,
  displayName: { text: `Place ${id}` },
  primaryType,
  types: [primaryType],
  location: { latitude: 34.11, longitude: -84.27 },
  rating: 4.6,
  userRatingCount: 500,
  photos: [{ name: 'p' }],
  businessStatus: 'OPERATIONAL',
  ...extra,
});

describe('pickAround', () => {
  it('takes well-regarded places with a photo that the community does not have', () => {
    const picks = pickAround(
      [
        place('a', 'supermarket'),
        place('b', 'restaurant', { rating: 3.9 }),
        place('c', 'park', { photos: [] }),
        place('d', 'cafe'),
        place('e', 'gym', { location: { latitude: 34.3, longitude: -84.27 } }),
      ] as never,
      { center, have: new Set(['d']), haveByKind: new Map() },
    );
    expect(picks.map((p) => [p.place.id, p.kind])).toEqual([['a', 'errands']]);
  });

  it('stops a kind at six, counting what the page already shows', () => {
    const many = Array.from({ length: 5 }, (_, i) => place(`r${i}`, 'restaurant'));
    const picks = pickAround(many as never, {
      center,
      have: new Set(),
      haveByKind: new Map([['eat', 3]]),
    });
    expect(picks).toHaveLength(3);
  });
});

describe('nameKey', () => {
  it('folds a name to compare it', async () => {
    const { nameKey } = await import('./around');
    expect(nameKey('Rumi’s Kitchen – Avalon')).toBe('rumi s kitchen avalon');
    expect(nameKey('Publix Super Market at Bethany Village')).toBe(
      'publix super market at bethany village',
    );
  });
});

describe('parsePlaceNotes', () => {
  it('keeps a sentence per id and drops what is not one', () => {
    expect(
      parsePlaceNotes(
        '```json\n{"p1": "  Weekly shop with a hot-food counter. ", "p2": 4, "p3": "", "p4": "' +
          'x'.repeat(200) +
          '"}\n```',
      ),
    ).toEqual({ p1: 'Weekly shop with a hot-food counter.' });
    expect(parsePlaceNotes('no json here')).toEqual({});
  });
});
