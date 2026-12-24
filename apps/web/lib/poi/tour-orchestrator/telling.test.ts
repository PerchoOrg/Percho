import { describe, expect, it } from 'vitest';
import {
  TELLINGS,
  isComplex,
  isInTown,
  isPrivateAmenity,
  namedTelling,
  tellingBrief,
  tellingForCommunity,
  tellingForNeighborhood,
  tellingPlaces,
  tellingStops,
  tellingVoice,
} from './telling';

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

describe('the six tellings', () => {
  it('are three for a neighborhood in town and three for a community with its own act', () => {
    expect(TELLINGS.filter(isInTown)).toEqual(['saturday', 'first-month', 'on-foot']);
    expect(TELLINGS.filter((t) => !isInTown(t))).toEqual(['neighbor', 'guide', 'one-story']);
  });

  it('each has a voice and a way of its own', () => {
    expect(tellingVoice('neighbor')).toContain('warm');
    expect(tellingVoice('guide')).toContain('brisk');
    expect(tellingBrief('guide')).toContain('no return at the end');
    expect(tellingBrief('one-story')).toContain('THE STORY');
    expect(tellingBrief('neighbor')).toContain('come back to it');
    expect(new Set(TELLINGS.map((t) => tellingBrief(t))).size).toBe(6);
  });
});

describe('which telling a film gets', () => {
  it('follows what there is to tell of the community', () => {
    expect(tellingForCommunity({ stories: 7, own: 3, used: {} }).key).toBe('neighbor');
    expect(tellingForCommunity({ stories: 2, own: 3, used: {} }).key).toBe('one-story');
    expect(tellingForCommunity({ stories: 0, own: 1, used: {} }).key).toBe('guide');
  });

  it('gives a community no picture shows a guide, never a neighbor at its gate', () => {
    const told = tellingForCommunity({ stories: 7, own: 0, unseen: true, used: { guide: 1 } });
    expect(told.key).toBe('one-story');
    expect(told.why).toContain('no picture of it');
    expect(tellingForCommunity({ stories: 0, own: 0, unseen: true, used: {} }).key).toBe('guide');
  });

  it('and of the ways that fit, takes the one its city has heard least', () => {
    const used = { neighbor: 3, 'one-story': 1 };
    expect(tellingForCommunity({ stories: 7, own: 3, used }).key).toBe('one-story');
    // A place with a great deal of its own may be guided, however much there is to tell.
    expect(tellingForCommunity({ stories: 7, own: 8, used }).key).toBe('guide');
    // Never a way that does not fit, however rare it is.
    expect(tellingForCommunity({ stories: 0, own: 1, used: { guide: 9 } }).key).toBe('guide');
  });

  it('gives a neighborhood a day or a walk only when it has the places for one', () => {
    expect(tellingForNeighborhood({ walkable: 5, evenings: 1, used: {} }).key).toBe('first-month');
    const all = { walkable: 20, evenings: 6 };
    expect(tellingForNeighborhood({ ...all, used: { 'first-month': 1 } }).key).toBe('saturday');
    expect(tellingForNeighborhood({ ...all, used: { 'first-month': 1, saturday: 1 } }).key).toBe(
      'on-foot',
    );
  });
});

describe('tellingPlaces', () => {
  it('offers places till their pictures come to what is wanted, and all of them when they never do', () => {
    // Two pictures a place.
    expect(tellingPlaces(40, (n) => n * 2, 39)).toBe(20);
    expect(tellingPlaces(9, (n) => n * 2, 39)).toBe(9);
    expect(tellingPlaces(0, () => 0, 39)).toBe(0);
  });
});
