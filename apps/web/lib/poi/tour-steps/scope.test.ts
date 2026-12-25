import { describe, expect, it } from 'vitest';
import {
  AREA_TOUR,
  CITY_TOUR,
  COMMUNITY_TOUR,
  assembliesTableOf,
  cityTablesOf,
  filmedAsCity,
  idColumnOf,
  ownerOf,
  poisTableOf,
  runsTableOf,
  tourScopeOf,
} from './scope';

describe('tour scopes (phase318; a metro area its own since phase1303)', () => {
  it('names a metro area’s own tables, none of a city’s', () => {
    expect(AREA_TOUR).toMatchObject({
      kind: 'area',
      entityTable: 'metro_areas',
      idColumn: 'metro_area_id',
      runsTable: 'metro_area_tour_runs',
      poisTable: 'metro_area_pois',
      assembliesTable: 'metro_area_tour_assemblies',
    });
    expect(AREA_TOUR.poiScope).toMatchObject({
      kind: 'area',
      entityTable: 'metro_areas',
      idColumn: 'metro_area_id',
      poiTable: 'metro_area_pois',
      photoJoinTable: 'metro_area_poi_photos',
    });
    const named = JSON.stringify({ ...AREA_TOUR, poiScope: { ...AREA_TOUR.poiScope } });
    expect(named).not.toMatch(/"cit(y|ies)[_"]/);
  });

  it('finds a scope by the kind a board carries', () => {
    expect(tourScopeOf('community')).toBe(COMMUNITY_TOUR);
    expect(tourScopeOf('city')).toBe(CITY_TOUR);
    expect(tourScopeOf('area')).toBe(AREA_TOUR);
  });

  it('films an area the city film’s way, and a community its own', () => {
    expect(filmedAsCity(CITY_TOUR)).toBe(true);
    expect(filmedAsCity(AREA_TOUR)).toBe(true);
    expect(filmedAsCity(COMMUNITY_TOUR)).toBe(false);
  });

  it('hands a city’s step the tables of the place it is run for', () => {
    expect(cityTablesOf(CITY_TOUR)).toEqual({
      place: 'cities',
      pois: 'city_pois',
      rulings: 'city_poi_photos',
      runs: 'city_tour_runs',
      cuts: 'city_tour_assemblies',
      id: 'city_id',
    });
    expect(cityTablesOf(AREA_TOUR)).toEqual({
      place: 'metro_areas',
      pois: 'metro_area_pois',
      rulings: 'metro_area_poi_photos',
      runs: 'metro_area_tour_runs',
      cuts: 'metro_area_tour_assemblies',
      id: 'metro_area_id',
    });
    expect(() => cityTablesOf(COMMUNITY_TOUR)).toThrow(/no city tables/);
  });

  it('sends every query the scope’s real names, whatever they are typed as', () => {
    expect(poisTableOf(AREA_TOUR)).toBe('metro_area_pois');
    expect(runsTableOf(AREA_TOUR)).toBe('metro_area_tour_runs');
    expect(assembliesTableOf(AREA_TOUR)).toBe('metro_area_tour_assemblies');
    expect(idColumnOf(AREA_TOUR)).toBe('metro_area_id');
    expect(ownerOf(AREA_TOUR, 'x')).toEqual({ metro_area_id: 'x' });
    expect(ownerOf(CITY_TOUR, 'x')).toEqual({ city_id: 'x' });
  });
});
