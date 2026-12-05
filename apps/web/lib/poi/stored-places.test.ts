import { describe, expect, it } from 'vitest';
import type { PlaceResult } from './google-places';
import { matchStoredPlace, nameKey } from './stored-places';

const place = (id: string, name: string, lat: number, lng: number): PlaceResult =>
  ({
    id,
    displayName: { text: name },
    location: { latitude: lat, longitude: lng },
  }) as PlaceResult;

const CENTER = { lat: 34.09, lng: -84.25 };

describe('nameKey', () => {
  it('folds case, accents and punctuation', () => {
    expect(nameKey('Rumi’s Kitchen – Avalon')).toBe('rumi s kitchen avalon');
    expect(nameKey('Publix Super Market at Bethany Village')).toBe(
      'publix super market at bethany village',
    );
  });
});

describe('matchStoredPlace', () => {
  const stored = [
    place('a', 'Cambridge High School', 34.12, -84.3),
    place('b', 'Publix Super Market at Bethany Village', 34.11, -84.29),
    place('far', 'Chick-fil-A', 34.2, -84.4),
    place('near', 'Chick-fil-A', 34.091, -84.251),
  ];

  it('finds a place by its whole name, whatever the punctuation', () => {
    expect(matchStoredPlace('cambridge high school', stored, CENTER)?.id).toBe('a');
    expect(matchStoredPlace('Chick-Fil-A', stored, CENTER)?.id).toBe('near');
  });

  it('leaves a part of a name to the search', () => {
    expect(matchStoredPlace('Publix', stored, CENTER)).toBeNull();
    expect(matchStoredPlace('Cambridge High', stored, CENTER)).toBeNull();
    expect(matchStoredPlace('', stored, CENTER)).toBeNull();
  });
});
