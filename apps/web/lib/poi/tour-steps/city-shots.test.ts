/**
 * The kind a beat's place is searched as when the beat has too few places
 * (phase868: Milton's horse-country beat stood on one stable).
 */
import { describe, expect, it } from 'vitest';
import { isStreetPicture, kindOf, researchBeats, sameSchool, schoolsToFind } from './city-shots';

describe('kindOf', () => {
  it('searches a Google type as a plural', () => {
    expect(kindOf('stable')).toBe('stables');
    expect(kindOf('park')).toBe('parks');
    expect(kindOf('hiking_area')).toBe('hiking areas');
    expect(kindOf('library')).toBe('libraries');
  });
  it('has no kind for a generic type or a business', () => {
    expect(kindOf(null)).toBeNull();
    expect(kindOf('point_of_interest')).toBeNull();
    expect(kindOf('restaurant')).toBeNull();
    expect(kindOf('book_store')).toBeNull();
  });
});

describe('isStreetPicture (phase872)', () => {
  it('reads a street or downtown from a wanted picture', () => {
    expect(
      isStreetPicture(
        'the wide brick sidewalks of Canton Street lined with historic commercial buildings',
      ),
    ).toBe(true);
    expect(isStreetPicture('historic brick buildings lining Atlanta Street')).toBe(true);
    expect(isStreetPicture('a busy downtown block at dusk')).toBe(true);
    expect(isStreetPicture('the covered pedestrian bridge crossing Vickery Creek')).toBe(false);
    expect(isStreetPicture('a long residential street shaded by oak trees')).toBe(false);
  });
});

describe('researchBeats (phase896)', () => {
  it('asks for what research said the camera should show at the places that carry the film', () => {
    expect(
      researchBeats([
        {
          name: 'Cauley Creek Park',
          kind: 'signature',
          fact: 'f',
          film_priority: 'hero',
          visual_hook: 'The trail by the river.',
        },
        {
          name: 'Ocee Library',
          kind: 'daily',
          fact: 'f',
          film_priority: 'context',
          visual_hook: 'The front.',
        },
        { name: 'Medley', kind: 'downtown', fact: 'f', film_priority: 'supporting' },
      ]),
    ).toEqual([
      {
        chapter: 'signature',
        shots: ['The trail by the river.'],
        highlights: ['Cauley Creek Park'],
      },
    ]);
  });
});

describe('schoolsToFind (phase1462)', () => {
  const ranked = [
    { level: 'elementary', name: 'Fernwood Elementary' },
    { level: 'elementary', name: 'Canyon Creek Elementary' },
    { level: 'middle', name: 'Skyview Middle School' },
    { level: 'high', name: 'North Creek High School' },
    { level: 'college', name: 'University of Washington Bothell' },
  ];
  it('asks for the levels with no picture, in the order they are ranked', () => {
    expect(schoolsToFind(ranked, ['Bothell High School'])).toEqual([
      { level: 'elementary', names: ['Fernwood Elementary', 'Canyon Creek Elementary'] },
      { level: 'middle', names: ['Skyview Middle School'] },
    ]);
  });
  it('asks for nothing where every level is pictured, or none is ranked', () => {
    expect(schoolsToFind(ranked, ['A Elementary', 'B Middle School', 'C High School'])).toEqual([]);
    expect(schoolsToFind([], [])).toEqual([]);
  });
});

describe('sameSchool (phase1462)', () => {
  it('knows a school by its own words, not by what every school is called', () => {
    expect(sameSchool('Frantz Coe Elementary School', 'Coe Elementary School')).toBe(true);
    expect(sameSchool('Fernwood Elementary', 'Fernwood Elementary School')).toBe(true);
    expect(sameSchool('Fernwood Elementary', 'Westhill Elementary School')).toBe(false);
    expect(sameSchool('International School', 'Tyee Middle School')).toBe(false);
  });
});
