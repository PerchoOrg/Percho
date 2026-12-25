/**
 * A community's own places on Google (phase366). Cases are the live results
 * of 2026-11-21 for Wild Timber, Windermere and Sugarloaf Country Club.
 */
import { describe, expect, it } from 'vitest';
import type { PlaceResult } from './google-places';
import { borrowsTheName, carriesCommunityName, isOwnPlace } from './own-places';

const WILD_TIMBER = { lat: 34.112867, lng: -84.093641 };

const place = (over: Partial<PlaceResult> = {}): PlaceResult => ({
  id: 'p1',
  displayName: { text: 'Wild Timber Hoa Cabin Club' },
  primaryType: 'association_or_organization',
  types: ['association_or_organization', 'point_of_interest', 'establishment'],
  location: { latitude: 34.1135, longitude: -84.0921 },
  photos: [{ name: 'places/p1/photos/a' }],
  ...over,
});

describe('carriesCommunityName', () => {
  it('needs every distinctive word', () => {
    expect(carriesCommunityName('Wild Timber', 'Wild Timber Hoa Cabin Club')).toBe(true);
    expect(carriesCommunityName('Wild Timber', 'Timber Ridge Pool')).toBe(false);
  });

  it('ignores generic words in the community name', () => {
    expect(carriesCommunityName('Sugarloaf Country Club', 'TPC Sugarloaf')).toBe(true);
    expect(carriesCommunityName('Windermere', 'Windermere Pool')).toBe(true);
  });

  it('wants the whole name when every word is generic', () => {
    expect(carriesCommunityName('The Commons', 'The Commons Pool')).toBe(true);
    expect(carriesCommunityName('The Commons', 'Peachtree Commons')).toBe(false);
  });
});

describe('isOwnPlace', () => {
  it('leaves out the rentals named after it', () => {
    const rentals = place({ displayName: { text: 'Wild Timber Apartments' } });
    expect(isOwnPlace('Wild Timber', WILD_TIMBER, rentals)).toBe(false);
    expect(
      isOwnPlace(
        'Wild Timber Lofts',
        WILD_TIMBER,
        place({ displayName: { text: 'Wild Timber Lofts' } }),
      ),
    ).toBe(true);
  });

  it('takes the HOA clubhouse', () => {
    expect(isOwnPlace('Wild Timber', WILD_TIMBER, place())).toBe(true);
  });

  it('refuses the street named after the community', () => {
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({
          displayName: { text: 'Wild Timber Road' },
          primaryType: undefined,
          types: ['route'],
        }),
      ),
    ).toBe(false);
  });

  it('refuses a business that borrows the name', () => {
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({
          displayName: { text: 'Wild Timber Realty' },
          primaryType: 'real_estate_agency',
          types: ['real_estate_agency'],
        }),
      ),
    ).toBe(false);
  });

  it('refuses a place without photos or too far away', () => {
    expect(isOwnPlace('Wild Timber', WILD_TIMBER, place({ photos: [] }))).toBe(false);
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({ location: { latitude: 34.14, longitude: -84.09 } }),
      ),
    ).toBe(false);
  });
});

describe('isOwnPlace — a park that carries the name (phase708, phase710)', () => {
  const park = (latitude: number) =>
    place({
      displayName: { text: 'Wild Timber Community Park' },
      primaryType: 'park',
      types: ['park'],
      location: { latitude, longitude: -84.0921 },
    });

  it("is the community's own inside half a mile", () => {
    expect(isOwnPlace('Wild Timber', WILD_TIMBER, park(34.1135))).toBe(true);
  });

  it("is the city's a mile off, where a clubhouse would still count", () => {
    expect(isOwnPlace('Wild Timber', WILD_TIMBER, park(34.1265))).toBe(false);
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({ location: { latitude: 34.1265, longitude: -84.0921 } }),
      ),
    ).toBe(true);
  });
});

describe('isOwnPlace — a club with a restaurant (phase366.10)', () => {
  it('keeps a golf club whose secondary types include a restaurant', () => {
    const tpc = place({
      displayName: { text: 'TPC Sugarloaf' },
      primaryType: 'golf_course',
      types: ['golf_course', 'sports_club', 'restaurant', 'food', 'establishment'],
      location: { latitude: 34.1135, longitude: -84.0921 },
    });
    expect(
      isOwnPlace('Wild Timber', WILD_TIMBER, { ...tpc, displayName: { text: 'Wild Timber Golf' } }),
    ).toBe(true);
  });

  it('still turns away a restaurant that borrows the name', () => {
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({
          displayName: { text: 'Wild Timber Grill' },
          primaryType: 'restaurant',
          types: ['restaurant'],
        }),
      ),
    ).toBe(false);
  });
});

describe('isOwnPlace — a station named for the area (phase1263)', () => {
  // MARTA's North Springs, 1.2 mi from the North Springs community: its bus
  // timetable board opened the film as "North Springs Entrance".
  const NORTH_SPRINGS = { lat: 33.950994, lng: -84.37722 };
  const marta = place({
    displayName: { text: 'North Springs' },
    primaryType: 'subway_station',
    types: ['subway_station', 'transit_station', 'transportation_service', 'establishment'],
    location: { latitude: 33.9449545, longitude: -84.3572075 },
  });

  it('is not the community it is named after', () => {
    expect(isOwnPlace('North Springs', NORTH_SPRINGS, marta)).toBe(false);
  });

  it('nor is a car park', () => {
    expect(
      isOwnPlace(
        'Wild Timber',
        WILD_TIMBER,
        place({ displayName: { text: 'Wild Timber Lot' }, primaryType: 'parking_lot' }),
      ),
    ).toBe(false);
  });

  it('turns the same kinds away in the plan, by primary type', () => {
    expect(borrowsTheName('subway_station')).toBe(true);
    expect(borrowsTheName('parking_lot')).toBe(true);
    expect(borrowsTheName('restaurant')).toBe(true);
    expect(borrowsTheName('association_or_organization')).toBe(false);
    expect(borrowsTheName('community_amenity')).toBe(false);
    expect(borrowsTheName(null)).toBe(false);
  });
});
