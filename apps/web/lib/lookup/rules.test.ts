import { describe, expect, it } from 'vitest';
import { type FeedRow, feedHomeOf, streetNameOf } from './fmls-home';
import { readGeocode } from './geocode';
import { milesBetween, nearest, sameHouse } from './rules';

describe('sameHouse', () => {
  it('matches the feed address to the geocoded line however the street kind is written', () => {
    expect(sameHouse('850 Lake Medlock Drive', '850 Lake Medlock Dr')).toBe(true);
    expect(sameHouse('5535 Grove Point Road', '5535 Grove Point Rd')).toBe(true);
    expect(sameHouse('120 N Main St', '120 Main St')).toBe(true);
  });

  it('keeps different numbers and streets apart', () => {
    expect(sameHouse('852 Lake Medlock Drive', '850 Lake Medlock Dr')).toBe(false);
    expect(sameHouse('850 Lake Forest Drive', '850 Lake Medlock Dr')).toBe(false);
    expect(sameHouse(null, '850 Lake Medlock Dr')).toBe(false);
  });
});

describe('nearest', () => {
  const at = { lat: 34.078216, lng: -84.191658 }; // Seven Oaks
  const places = [
    { id: 'windward', lat: 34.097563, lng: -84.238572 },
    { id: 'hillbrooke', lat: 34.062794, lng: -84.200496 },
    { id: 'no-point' },
    { id: 'bellmoore', lat: 34.053746, lng: -84.154872 },
  ];

  it('orders by distance, leaves out the one asked about and those without a point', () => {
    const got = nearest(places, at, 2, 'windward');
    expect(got.map((g) => g.place.id)).toEqual(['hillbrooke', 'bellmoore']);
    expect(got[0]?.miles).toBeCloseTo(1.2, 1);
  });

  it('measures miles', () => {
    expect(milesBetween(at, at)).toBe(0);
    expect(milesBetween(at, { lat: 34.097563, lng: -84.238572 })).toBeCloseTo(3.0, 1);
  });
});

describe('readGeocode', () => {
  const house = {
    status: 'OK',
    results: [
      {
        types: ['premise', 'street_address'],
        geometry: { location: { lat: 34.0382924, lng: -84.1878157 }, location_type: 'ROOFTOP' },
        address_components: [
          { long_name: '850', short_name: '850', types: ['street_number'] },
          { long_name: 'Lake Medlock Drive', short_name: 'Lake Medlock Dr', types: ['route'] },
          { long_name: 'Alpharetta', short_name: 'Alpharetta', types: ['locality', 'political'] },
          { long_name: 'Georgia', short_name: 'GA', types: ['administrative_area_level_1'] },
          { long_name: '30022', short_name: '30022', types: ['postal_code'] },
        ],
      },
    ],
  };

  it('reads a house', () => {
    expect(readGeocode(house)).toEqual({
      line: '850 Lake Medlock Dr',
      number: '850',
      route: 'Lake Medlock Dr',
      zip: '30022',
      place: 'Alpharetta, GA 30022',
      locality: 'Alpharetta',
      state: 'GA',
      lat: 34.0382924,
      lng: -84.1878157,
    });
  });

  it('takes nothing coarser than a house', () => {
    const city = {
      status: 'OK',
      results: [{ ...house.results[0], types: ['locality', 'political'] }],
    };
    expect(readGeocode(city)).toBeNull();
    expect(readGeocode({ status: 'ZERO_RESULTS', results: [] })).toBeNull();
    expect(readGeocode(null)).toBeNull();
  });
});

describe('the FMLS house', () => {
  const row: FeedRow = {
    ListingKey: '6d0ca585630e08db8465c209500e0643',
    ListingId: '7860747',
    PropertyType: 'Residential',
    StandardStatus: 'Active',
    StreetNumber: '850',
    StreetName: 'Lake Medlock',
    StreetSuffix: 'Drive',
    City: 'Alpharetta',
    StateOrProvince: 'GA',
    PostalCode: '30022',
    ListPrice: 750000,
    BedroomsTotal: 5,
    BathroomsTotalInteger: 4,
    BuildingAreaTotal: 4426,
    ListOfficeName: 'Keller Williams Realty Chattahoochee North, LLC',
    InternetEntireListingDisplayYN: true,
    InternetAddressDisplayYN: true,
    Media: [
      { MediaURL: 'https://cdn/b.jpg', MediaCategory: 'Photo', Order: 2 },
      { MediaURL: 'https://cdn/a.jpg', MediaCategory: 'Photo', Order: 1 },
      { MediaURL: 'https://cdn/plan.pdf', MediaCategory: 'Document', Order: 0 },
    ],
  };

  it('asks the feed by the street name without its kind or direction', () => {
    expect(streetNameOf('Lake Medlock Dr')).toBe('Lake Medlock');
    expect(streetNameOf('N Main St')).toBe('Main');
    expect(streetNameOf('Peachtree Industrial Blvd')).toBe('Peachtree Industrial');
    expect(streetNameOf('Broadway')).toBe('Broadway');
  });

  it('reads the house that is the street line, photos in order', () => {
    expect(feedHomeOf([row], '850 Lake Medlock Dr')).toEqual({
      key: '6d0ca585630e08db8465c209500e0643',
      mls: '7860747',
      status: 'Active',
      address: '850 Lake Medlock Drive',
      place: 'Alpharetta, GA 30022',
      price: 750000,
      beds: 5,
      baths: 4,
      sqft: 4426,
      office: 'Keller Williams Realty Chattahoochee North, LLC',
      photos: ['https://cdn/a.jpg', 'https://cdn/b.jpg'],
    });
  });

  it('shows no house for another street, a closed listing, a rental or one kept off the internet', () => {
    expect(feedHomeOf([row], '850 Lake Forest Dr')).toBeNull();
    expect(feedHomeOf([{ ...row, StandardStatus: 'Closed' }], '850 Lake Medlock Dr')).toBeNull();
    expect(
      feedHomeOf([{ ...row, PropertyType: 'Residential Lease' }], '850 Lake Medlock Dr'),
    ).toBeNull();
    expect(
      feedHomeOf([{ ...row, InternetAddressDisplayYN: false }], '850 Lake Medlock Dr'),
    ).toBeNull();
  });
});
