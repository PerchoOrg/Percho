import { describe, expect, it } from 'vitest';
import { isOfCity, schoolsFor } from './own-schools';

const city = {
  name: 'South Fulton',
  lat: 33.7,
  lng: -84.6,
  boundary: {
    type: 'Polygon' as const,
    coordinates: [
      [
        [-84.7, 33.5],
        [-84.5, 33.5],
        [-84.5, 33.75],
        [-84.7, 33.75],
        [-84.7, 33.5],
      ],
    ],
  },
};

describe('isOfCity', () => {
  it('is a school with the city’s address, inside its limits or near its centre', () => {
    expect(isOfCity({ city: 'South Fulton', lat: null, lng: null }, city)).toBe(true);
    expect(isOfCity({ city: 'Fairburn', lat: 33.55, lng: -84.6 }, city)).toBe(true);
    expect(isOfCity({ city: 'Atlanta', lat: 33.7, lng: -84.6 }, { ...city, boundary: null })).toBe(
      true,
    );
  });

  it('is no other', () => {
    expect(isOfCity({ city: 'Atlanta', lat: 33.8, lng: -84.3 }, city)).toBe(false);
    expect(isOfCity({ city: 'Atlanta', lat: null, lng: null }, city)).toBe(false);
  });
});

describe('schoolsFor (phase1690)', () => {
  const town = { name: 'Rutledge', state: 'GA', lat: 33.63, lng: -83.61, boundary: null };
  const school = (level: string, lat: number, id: string, city = 'Madison') => ({
    level,
    lat,
    lng: -83.61,
    id,
    city,
  });
  const grade = school('elementary', 33.63, 'GA-704-0001', 'Rutledge');
  const near = school('high', 33.7, 'GA-704-0002');
  const far = school('high', 33.8, 'GA-704-0003');
  const other = school('high', 33.69, 'GA-786-0300');
  const gone = school('middle', 34.3, 'GA-704-0004');

  it('adds the nearest of the district at a level the town has none of', () => {
    const found = schoolsFor([grade, far, near, other, gone], town, undefined);
    expect(found).toEqual({ schools: [grade, near], district: 'GA-704' });
  });

  it('takes the county’s district where the town has no school at all', () => {
    expect(schoolsFor([near, other], town, 'GA-704').schools).toEqual([near]);
    expect(schoolsFor([near, other], town, undefined)).toEqual({
      schools: [],
      district: undefined,
    });
  });

  it('is in its county’s district with another’s high school nearer by', () => {
    // Hapeville: an elementary school of Fulton's, and Atlanta's high school three miles off.
    const atlantas = school('high', 33.66, 'GA-761-0001');
    expect(schoolsFor([grade, atlantas, near], town, 'GA-761')).toEqual({
      schools: [grade, atlantas, near],
      district: 'GA-704',
    });
    // Jenkinsburg: no school of its own, and Henry County's all around it.
    const henrys = school('elementary', 33.64, 'GA-675-0001', 'Locust Grove');
    expect(schoolsFor([henrys, near], town, 'GA-704')).toEqual({
      schools: [henrys, near],
      district: 'GA-704',
    });
  });

  it('takes no school of a city of the same name in another state, and no charter for a district', () => {
    const washingtons = school('high', 33.63, 'WA-17408-0001', 'Rutledge');
    const charter = school('elementary', 33.63, 'GA-7830614-0614', 'Rutledge');
    expect(schoolsFor([washingtons, charter, near], town, 'GA-704')).toEqual({
      schools: [charter, near],
      district: 'GA-704',
    });
  });
});
