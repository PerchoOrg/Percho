import { describe, expect, it } from 'vitest';
import { galleryFromMedia, homeBgmPath, placeFieldsFromBridge } from './community-homes';
import type { BridgeListingRow } from './listing-refresh';

const photo = (url: string, Order: number | null, MediaCategory = 'Photo') => ({
  MediaURL: url,
  MediaCategory,
  Order,
});

describe('galleryFromMedia', () => {
  it("keeps the listing agent's order, and only photos", () => {
    const media = [
      photo('https://cdn/x/3.jpeg', 3),
      photo('https://cdn/x/1.jpeg', 1),
      photo('https://cdn/x/tour.mp4', 2, 'Video'),
      photo('http://cdn/x/plain.jpeg', 0),
    ];
    const sizes = new Map([['https://cdn/x/1.jpeg', { width: 1024, height: 682 }]]);
    expect(galleryFromMedia(media, sizes)).toEqual([
      { url: 'https://cdn/x/1.jpeg', w: 1024, h: 682 },
      { url: 'https://cdn/x/3.jpeg', w: null, h: null },
    ]);
  });

  it('is empty for a listing with no media', () => {
    expect(galleryFromMedia(null, new Map())).toEqual([]);
  });

  it('passes over a photo the feed gives no address for', () => {
    const media = [
      { MediaCategory: 'Photo', Order: 1 },
      { MediaURL: 'https://cdn/a.jpg', MediaCategory: 'Photo', Order: 2 },
    ];
    expect(galleryFromMedia(media, new Map())).toEqual([
      { url: 'https://cdn/a.jpg', w: null, h: null },
    ]);
  });
});

describe('placeFieldsFromBridge', () => {
  const row = {
    UnparsedAddress: ' 12 Oak Lane ',
    City: 'Suwanee',
    StateOrProvince: 'GA',
    PostalCode: '30024',
    Latitude: 34.05,
    Longitude: -84.07,
  } as BridgeListingRow;

  it('reads where the home is', () => {
    expect(placeFieldsFromBridge(row)).toEqual({
      address: '12 Oak Lane',
      city: 'Suwanee',
      state: 'GA',
      zip: '30024',
      lat: 34.05,
      lng: -84.07,
    });
  });

  it('brings in no home without a street address, a city or a state', () => {
    expect(placeFieldsFromBridge({ ...row, UnparsedAddress: null })).toBeNull();
    expect(placeFieldsFromBridge({ ...row, City: null })).toBeNull();
    expect(placeFieldsFromBridge({ ...row, StateOrProvince: null })).toBeNull();
  });
});

describe('homeBgmPath', () => {
  const candidates = [
    { path: 'acoustic/a.mp3' },
    { path: 'acoustic/b.mp3' },
    { path: 'piano/p.mp3' },
  ].map((c) => ({
    ...c,
    meta: {
      title: c.path,
      vibe: c.path.startsWith('piano') ? ('piano' as const) : ('acoustic' as const),
      role: 'lead' as const,
      energy: 'gentle' as const,
      tags: [],
      source: 'upload',
      created_at: '2026-01-01',
    },
  }));
  const base = { candidates, cityPrices: [], allPrices: [], usage: {}, incumbent: null };

  it('takes the instruments from the year built', () => {
    expect(homeBgmPath({ ...base, home: { id: 'h1', price: 500_000, yearBuilt: 2021 } })).toBe(
      'piano/p.mp3',
    );
    expect(homeBgmPath({ ...base, home: { id: 'h1', price: 500_000, yearBuilt: 1994 } })).toMatch(
      /^acoustic\//,
    );
  });

  it('spreads the homes over the tracks, and a home keeps the one it has', () => {
    const home = { id: 'h2', price: null, yearBuilt: 1990 };
    expect(homeBgmPath({ ...base, home, usage: { 'acoustic/a.mp3': 4 } })).toBe('acoustic/b.mp3');
    expect(
      homeBgmPath({ ...base, home, usage: { 'acoustic/a.mp3': 4 }, incumbent: 'acoustic/a.mp3' }),
    ).toBe('acoustic/a.mp3');
  });

  it("does not give a home the track of its community's other homes", () => {
    const home = { id: 'h3', price: null, yearBuilt: 2021 };
    const near = { 'piano/p.mp3': 1 };
    expect(homeBgmPath({ ...base, home, near })).toMatch(/^acoustic\//);
    expect(homeBgmPath({ ...base, home, near, incumbent: 'piano/p.mp3' })).toMatch(/^acoustic\//);
  });

  it('has no track when the library is empty', () => {
    expect(
      homeBgmPath({ ...base, candidates: [], home: { id: 'h', price: 1, yearBuilt: 1 } }),
    ).toBeNull();
  });
});
