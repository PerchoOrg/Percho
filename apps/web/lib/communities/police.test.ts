import { describe, expect, it } from 'vitest';
import { forceAt, policeCrimeOf } from './police';

const forces = {
  cities: new Set(['suwanee-ga', 'alpharetta-ga']),
  counties: new Set(['forsyth-ga', 'gwinnett-ga']),
};

describe('forceAt', () => {
  it('is the city’s police inside the limits of a city that has them', () => {
    expect(forceAt({ city: 'Suwanee', county: 'Gwinnett', state: 'GA' }, forces)).toEqual({
      level: 'city',
      name: 'Suwanee',
      state: 'GA',
    });
  });

  it('is the county’s outside any city, whatever the address says', () => {
    expect(forceAt({ county: 'Forsyth', state: 'GA' }, forces)?.name).toBe('Forsyth');
  });

  it('is the county’s inside a city with no police of its own', () => {
    expect(forceAt({ city: 'Sugar Hill', county: 'Gwinnett', state: 'GA' }, forces)).toEqual({
      level: 'county',
      name: 'Gwinnett',
      state: 'GA',
    });
  });

  it('is nobody where the FBI lists no force', () => {
    expect(forceAt({ county: 'Beaufort', state: 'SC' }, forces)).toBeNull();
  });
});

describe('policeCrimeOf', () => {
  it('sends the force’s figure and whose it is', () => {
    const crime = policeCrimeOf({
      level: 'city',
      name: 'Suwanee',
      state: 'GA',
    });
    expect(crime).toMatchObject({ rate: 131, level: 'city', place: 'Suwanee' });
  });

  it('never gives a county the figure of a city of the same name, nor the other way', () => {
    expect(policeCrimeOf({ level: 'county', name: 'Suwanee', state: 'GA' })).toBeUndefined();
  });

  it('says nothing for a small city with police of its own: no county stands in for it', () => {
    expect(policeCrimeOf({ level: 'city', name: 'Hoschton', state: 'GA' })).toBeUndefined();
    expect(policeCrimeOf(null)).toBeUndefined();
  });
});
