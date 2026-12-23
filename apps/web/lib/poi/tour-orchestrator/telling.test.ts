import { describe, expect, it } from 'vitest';
import { isComplex, isPrivateAmenity, namedTelling, tellingBrief, tellingStops } from './telling';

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
const order = (t: Parameters<typeof tellingStops>[1]) =>
  tellingStops(shots, t, of).map((s) => s.shots.map((x) => x.photo_id).join('+'));

describe('tellingStops', () => {
  it('a Saturday runs by the hour each place belongs to and ends after dark', () => {
    expect(order('saturday')).toEqual([
      'street+roofs',
      'market',
      'school-1+school-2',
      'park',
      'dinner',
      'club',
    ]);
  });

  it('a first month goes from near to far and ends at home', () => {
    expect(order('first-month')).toEqual([
      'street+roofs',
      'market',
      'dinner',
      'park',
      'school-1+school-2',
      'club',
      'street+roofs',
    ]);
  });

  it('a walk goes outward and stops at its farthest place', () => {
    expect(order('on-foot')).toEqual([
      'street+roofs',
      'market',
      'dinner',
      'park',
      'school-1+school-2',
      'club',
    ]);
  });

  it('a walk does not end at a gym', () => {
    const far = { ...of, out: (id: string) => (id === 'gym' ? 27 : of.out(id)) };
    const out = tellingStops([...shots, shot('gym', 'gym', 'fitness')], 'on-foot', far);
    expect(out.at(-1)?.id).toBe('eddies');
  });

  it('a place it knows nothing of comes last', () => {
    const out = tellingStops([...shots, shot('x', 'unknown', 'other')], 'on-foot', of);
    expect(out.at(-1)?.id).toBe('unknown');
  });
});

describe('a neighbor shows you round', () => {
  it('goes in at the gate, through its own act, out to the nearest, and home', () => {
    const club = [
      shot('gate', 'site', 'amenities', 'Legacy Park Entrance'),
      shot('pool', 'site', 'amenities', 'Legacy Park Pool'),
      shot('street', 'site', 'amenities', 'Legacy Park Neighborhood'),
      shot('lake', 'site', 'amenities', 'Legacy Park Lake'),
      shot('school', 'elementary', 'schools', 'Big Shanty'),
      shot('park', 'swift', 'outdoor', 'Swift-Cantrell Park'),
    ];
    const stops = tellingStops(club, 'neighbor', {
      out: (id) => ({ elementary: 900, swift: 400 })[id] ?? 0,
      time: () => null,
    });
    expect(stops.map((s) => s.shots.map((x) => x.photo_id).join('+'))).toEqual([
      'gate+street',
      'pool',
      'lake',
      'park',
      'school',
      'gate+street',
    ]);
    expect(stops.map((s) => Boolean(s.own))).toEqual([false, true, true, false, false, false]);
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
    const b = tellingBrief('on-foot', [{ name: 'Zoo Atlanta', minutes: 8 }]);
    expect(b).toContain('Zoo Atlanta 8 min');
  });
});
