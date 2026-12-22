import { describe, expect, it } from 'vitest';
import { arrangeTelling, isComplex, isPrivateAmenity, namedTelling, tellingBrief } from './telling';

const shot = (photo_id: string, poi_id: string, bucket: string, poi_name = poi_id) => ({
  photo_id,
  poi_id,
  bucket,
  poi_name,
});
// The neighborhood's streets, a school with two pictures, a club at night, a market, a park.
const shots = [
  shot('club', 'eddies', 'nightlife', "Eddie's Attic"),
  shot('street', 'own-streets', 'amenities'),
  shot('school-1', 'school', 'schools'),
  shot('school-2', 'school', 'schools'),
  shot('roofs', 'own-aerial', 'amenities'),
  shot('dinner', 'scout', 'dining'),
  shot('market', 'market', 'shopping', 'Oakhurst Farmers Market'),
  shot('park', 'park', 'outdoor'),
];
const of = {
  out: (id: string) =>
    ({ 'own-streets': 0, 'own-aerial': 0, market: 3, scout: 4, park: 7, school: 8, eddies: 25 })[
      id
    ] ?? null,
  time: (id: string) => ({ club: 100 })[id] ?? 50,
};
const order = (t: Parameters<typeof arrangeTelling>[1]) =>
  arrangeTelling(shots, t, of).map((s) => s.photo_id);

describe('arrangeTelling', () => {
  it('a Saturday runs by the hour each place belongs to and ends after dark', () => {
    expect(order('saturday')).toEqual([
      'street',
      'roofs',
      'market',
      'school-1',
      'park',
      'dinner',
      'club',
    ]);
  });

  it('a first month goes from near to far and ends at home', () => {
    expect(order('first-month')).toEqual([
      'street',
      'market',
      'dinner',
      'park',
      'school-1',
      'club',
      'roofs',
    ]);
  });

  it('a walk goes outward and stops at its farthest place', () => {
    expect(order('on-foot')).toEqual([
      'street',
      'roofs',
      'market',
      'dinner',
      'park',
      'school-1',
      'club',
    ]);
  });

  it('a walk does not end at a gym', () => {
    const far = { ...of, out: (id: string) => (id === 'gym' ? 27 : of.out(id)) };
    const out = arrangeTelling([...shots, shot('gym', 'gym', 'fitness')], 'on-foot', far);
    expect(out.at(-1)?.photo_id).toBe('club');
  });

  it('a place it knows nothing of comes last', () => {
    const out = arrangeTelling([...shots, shot('x', 'unknown', 'other')], 'on-foot', of);
    expect(out.at(-1)?.photo_id).toBe('x');
  });
});

describe('what is not the neighborhood', () => {
  it('knows a private pool and an apartment complex', () => {
    expect(isPrivateAmenity('A well-maintained swimming pool and hot tub area')).toBe(true);
    expect(isPrivateAmenity('A sunny sidewalk scene with street trees and shops')).toBe(false);
    expect(isComplex(['apartment_complex', 'point_of_interest'])).toBe(true);
    expect(isComplex(['park', null])).toBe(false);
  });
});

describe('namedTelling', () => {
  it('reads a known telling off a run, and nothing else', () => {
    expect(namedTelling({ telling: { key: 'on-foot' } })).toBe('on-foot');
    expect(namedTelling({ telling: { key: 'a year' } })).toBeNull();
    expect(namedTelling(null)).toBeNull();
  });
});

describe('tellingBrief', () => {
  it('gives a walk its minutes', () => {
    const b = tellingBrief('on-foot', 'Grant Park', [{ name: 'Zoo Atlanta', minutes: 8 }]);
    expect(b).toContain('Zoo Atlanta: 8 min');
  });
});
