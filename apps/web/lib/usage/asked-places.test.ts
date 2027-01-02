import { describe, expect, it } from 'vitest';
import { type KnownPlaces, type RequestRow, askedPlaces } from './asked-places';

const known: KnownPlaces = {
  communities: [{ id: 'dove', slug: 'dove-lake', name: 'Dove Lake', city: 'Grayson', state: 'GA' }],
  cities: [
    { id: 'macon', slug: 'macon-ga', name: 'Macon', state: 'GA' },
    { id: 'atl', slug: 'atlanta-ga', name: 'Atlanta', state: 'GA' },
  ],
  areas: [
    { id: 'bos', slug: 'greater-boston-ma', name: 'Greater Boston', state: 'MA' },
    { id: 'dc', slug: 'washington-dc-area', name: 'Washington, D.C. Area', state: 'DC' },
    { id: 'msp', slug: 'msp', name: 'Greater Minneapolis-Saint Paul', state: 'MN' },
  ],
};

const row = (q: string, over: Partial<RequestRow> = {}): RequestRow => ({
  q,
  place_kind: null,
  place_name: null,
  community_id: null,
  install_id: 'phone-1',
  user_id: null,
  lat: null,
  lng: null,
  pin_near: null,
  created_at: '2026-12-31T20:46:14Z',
  ...over,
});
const only = (r: RequestRow) => askedPlaces([r], known)[0];

describe('askedPlaces', () => {
  it('reads a metro area back from the words the app’s button sends', () => {
    expect(only(row('greater boston metro area'))).toMatchObject({
      key: 'area:bos',
      place: { level: 'area', id: 'bos', href: '/watch/area/greater-boston-ma' },
      name: 'Greater Boston',
      detail: 'Metro area · MA',
    });
    expect(only(row('washington d c area metro area'))?.key).toBe('area:dc');
    // Words are stored to 40 characters.
    expect(only(row('greater minneapolis-saint paul metro are'))?.key).toBe('area:msp');
  });

  it('reads a city from the button’s words, and from a search that named one', () => {
    expect(only(row('macon ga'))).toMatchObject({ key: 'city:macon', detail: 'City · GA' });
    expect(only(row('atlanta', { place_kind: 'city', place_name: 'Atlanta' }))?.key).toBe(
      'city:atl',
    );
    expect(only(row('helen', { place_kind: 'city', place_name: 'Helen' }))).toMatchObject({
      place: null,
      name: 'Helen',
      detail: 'City',
    });
  });

  it('keeps words that name nothing, with where their pin was put', () => {
    expect(only(row('rivewalk'))).toMatchObject({
      place: null,
      name: '“rivewalk”',
      detail: 'Not a place Percho knows',
    });
    expect(only(row('rivewalk', { lat: 34, lng: -84, pin_near: 'River Walk' }))?.detail).toBe(
      'Pin near River Walk',
    );
  });

  it('is one row a place, asked for last first, each person once', () => {
    const dove = { community_id: 'dove', place_kind: 'community' };
    const list = askedPlaces(
      [
        row('dove lake', { ...dove, user_id: 'ann', created_at: '2026-12-15T01:00:00Z' }),
        row('dove lk', { ...dove, user_id: 'ann', created_at: '2026-12-15T02:00:00Z' }),
        row('dove lake', { ...dove, user_id: 'bo', created_at: '2026-12-16T00:00:00Z' }),
        row('greater boston metro area', { created_at: '2026-12-15T12:00:00Z' }),
      ],
      known,
    );
    expect(list.map((p) => p.key)).toEqual(['community:dove', 'area:bos']);
    expect(list[0]?.askers.map((a) => a.userId)).toEqual(['bo', 'ann']);
    expect(list[0]?.lastAt).toBe('2026-12-16T00:00:00Z');
  });
});
