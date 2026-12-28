import { describe, expect, it } from 'vitest';
import {
  TELLINGS,
  isComplex,
  isPrivateAmenity,
  namedTelling,
  tellingBrief,
  tellingForCommunity,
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

describe('tellingStops', () => {
  it('is the community itself, each thing it has, then the places around it, the nearest first', () => {
    const club = [
      shot('gate', 'site', 'amenities', 'Legacy Park Entrance'),
      shot('pool', 'site', 'amenities', 'Legacy Park Pool'),
      shot('street', 'site', 'amenities', 'Legacy Park Neighborhood'),
      shot('lake', 'site', 'amenities', 'Legacy Park Lake'),
      shot('school', 'elementary', 'schools', 'Big Shanty'),
      shot('park', 'swift', 'outdoor', 'Swift-Cantrell Park'),
    ];
    const out = (id: string) => ({ elementary: 900, swift: 400 })[id] ?? null;
    const stops = tellingStops([...club, shot('x', 'unknown', 'other')], out);
    expect(stops.map((s) => s.shots.map((x) => x.photo_id).join('+'))).toEqual([
      'gate+street',
      'pool',
      'lake',
      'park',
      'school',
      // One it knows nothing of comes last.
      'x',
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
    expect(namedTelling({ telling: { key: 'guide' } })).toBe('guide');
    // An in-town film's own ways, until phase1419: such a film is told as any other now.
    expect(namedTelling({ telling: { key: 'on-foot' } })).toBeNull();
    expect(namedTelling(null)).toBeNull();
  });
});

describe('the three tellings', () => {
  it('each has a voice and a way of its own', () => {
    expect(tellingVoice('neighbor')).toContain('warm');
    expect(tellingVoice('guide')).toContain('brisk');
    expect(tellingBrief('guide')).toContain('no return at the end');
    expect(tellingBrief('one-story')).toContain('THE STORY');
    expect(tellingBrief('neighbor')).toContain('come back to it');
    expect(new Set(TELLINGS.map((t) => tellingBrief(t))).size).toBe(3);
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
});

describe('tellingPlaces', () => {
  it('offers places till their pictures come to what is wanted, and all of them when they never do', () => {
    // Two pictures a place.
    expect(tellingPlaces(40, (n) => n * 2, 39)).toBe(20);
    expect(tellingPlaces(9, (n) => n * 2, 39)).toBe(9);
    expect(tellingPlaces(0, () => 0, 39)).toBe(0);
  });
});
