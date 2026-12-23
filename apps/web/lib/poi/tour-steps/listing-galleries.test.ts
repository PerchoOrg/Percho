/**
 * Which photos of an FMLS listing gallery show the community.
 *
 * Owner 2026-12-03: 「用fmls的照片 并把这个决定写进管线」 — the feed's own
 * `ImageOf` label decides, not a person and not a model.
 */

import type { ResoMedia, ResoProperty } from '@/lib/mls/reso-types';
import { describe, expect, it } from 'vitest';
import {
  isOfCommunity,
  pickAcrossListings,
  pickCommunityMedia,
  subdivisionFilter,
  subdivisionKeys,
  subdivisionsFilter,
} from './listing-galleries';

const gallery = (labels: Array<string | null>): ResoMedia[] =>
  labels.map((ImageOf, i) => ({
    MediaKey: `m${i + 1}`,
    ResourceRecordKey: 'k',
    MediaURL: `https://example.test/${i + 1}.jpeg`,
    Order: i + 1,
    MediaCategory: 'Photo',
    ImageOf,
    ShortDescription: null,
    ModificationTimestamp: null,
  }));

const orders = (media: ResoMedia[]) => pickCommunityMedia(media).map((m) => m.Order);

describe('pickCommunityMedia', () => {
  it('takes the photos the feed labels for the community, not the home', () => {
    expect(
      orders(gallery(['Front of Structure', 'Kitchen', 'Pool', 'Aerial View', 'Community'])),
    ).toEqual([3, 4, 5]);
  });

  it('takes an unlabelled photo between two community photos — the playground', () => {
    expect(orders(gallery(['Bedroom', 'Pool', 'Other', 'Pool', 'Floor Plan']))).toEqual([2, 3, 4]);
  });

  it('leaves an unlabelled photo that sits among the rooms', () => {
    expect(
      orders(gallery(['Community', 'Entry', 'Other', 'Office', null, 'Deck', 'Pool'])),
    ).toEqual([1, 7]);
  });

  it('leaves the trailing reports after the last community photo', () => {
    expect(orders(gallery(['Community', 'Other', 'Floor Plan', 'Other']))).toEqual([1]);
  });

  it('takes nothing from a gallery with no labels', () => {
    expect(orders(gallery([null, null, null]))).toEqual([]);
  });

  it('does not read Parking as a park', () => {
    expect(orders(gallery(['Parking', 'Park']))).toEqual([2]);
  });
});

describe('subdivisionFilter', () => {
  it('matches the name without case, in its city, among displayable homes for sale', () => {
    const f = subdivisionFilter("St. Ive's", 'Johns Creek');
    expect(f).toContain("tolower(SubdivisionName) eq 'st. ive''s'");
    expect(f).toContain("City eq 'Johns Creek'");
    expect(f).toContain("PropertyType eq 'Residential'");
    expect(f).not.toContain('Withdrawn');
    expect(f).not.toContain('Expired');
  });
});

describe('pickCommunityMedia — a listing with its own pool (phase840)', () => {
  const gallery: ResoMedia[] = [
    { MediaURL: 'a', Order: 1, ImageOf: 'Front of Home' },
    { MediaURL: 'b', Order: 2, ImageOf: 'Pool' },
    { MediaURL: 'c', Order: 3, ImageOf: 'Community' },
    { MediaURL: 'd', Order: 4, ImageOf: 'Aerial View' },
  ] as ResoMedia[];
  it("leaves out its Pool photos and keeps the community's", () => {
    expect(pickCommunityMedia(gallery, true).map((m) => m.Order)).toEqual([3, 4]);
  });
  it('keeps the Pool photos of a listing without one', () => {
    expect(pickCommunityMedia(gallery, false).map((m) => m.Order)).toEqual([2, 3, 4]);
  });
});

describe('pickAcrossListings (phase1202)', () => {
  const listing = (id: string, labels: string[]) =>
    ({ ListingId: id, Media: gallery(labels) }) as ResoProperty;
  const from = (listings: ResoProperty[]) => [
    ...new Set(pickAcrossListings(listings).map((p) => p.listing.ListingId)),
  ];

  it('finds the pool in the nineteenth listing when the newest show none — Settingdown Farms', () => {
    const bare = Array.from({ length: 18 }, (_, i) =>
      listing(`${i + 1}`, ['Front of Structure', 'Floor Plan']),
    );
    expect(from([...bare, listing('19', ['Kitchen', 'Pool'])])).toEqual(['19']);
  });

  it('stops at the newest eight when they show the community', () => {
    const full = Array.from({ length: 12 }, (_, i) =>
      listing(`${i + 1}`, ['Pool', 'Pool', 'Community', 'Clubhouse', 'Lake']),
    );
    expect(from(full)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });
});

describe('a community’s listings by every name the feed has for it (phase1063.14)', () => {
  const at = { lat: 34.0729, lng: -84.1213 };

  it('makes one spelling of each name, the row’s own stray space included', () => {
    expect(subdivisionKeys('Bridleton ', ['Bridleton', 'BRIDLETON PH 2'])).toEqual(['bridleton']);
    expect(subdivisionKeys('Manor Golf Course & Country Club', ['The Manor'])).toEqual([
      'manor golf course and country club',
      'manor',
    ]);
  });

  it('asks the feed for any subdivision holding a name, without the city', () => {
    const f = subdivisionsFilter("St. Ive's ", ['st ives']);
    expect(f).toContain(
      "(contains(tolower(SubdivisionName),'st. ive''s') or contains(tolower(SubdivisionName),'st ives'))",
    );
    expect(f).not.toContain('City eq');
    expect(f).toContain("StandardStatus eq 'Closed'");
    expect(f).not.toContain('Withdrawn');
  });

  it('asks only around the community when it has a point', () => {
    const f = subdivisionsFilter('Harvest Park', ['harvest park'], at);
    expect(f).toContain('Latitude ge 34.0459 and Latitude le 34.0999');
    expect(f).toContain('Longitude ge -84.1539 and Longitude le -84.0887');
    expect(
      subdivisionsFilter('Harvest Park', ['harvest park'], { lat: null, lng: null }),
    ).not.toContain('Latitude');
  });

  it('keeps a listing of the same name near the community, not one across the metro', () => {
    const near = { SubdivisionName: 'Bridleton Ph 2', Latitude: 34.074, Longitude: -84.12 };
    expect(isOfCommunity(near, ['bridleton'], at)).toBe(true);
    expect(isOfCommunity({ ...near, Latitude: 33.77, Longitude: -84.29 }, ['bridleton'], at)).toBe(
      false,
    );
    expect(
      isOfCommunity({ ...near, SubdivisionName: 'Bridleton Crossing' }, ['bridleton'], at),
    ).toBe(false);
  });

  it('goes by the name alone where either has no point', () => {
    const noPoint = { SubdivisionName: 'Bridleton', Latitude: null, Longitude: null };
    expect(isOfCommunity(noPoint, ['bridleton'], at)).toBe(true);
    expect(
      isOfCommunity({ ...noPoint, Latitude: 33.77, Longitude: -84.29 }, ['bridleton'], {
        lat: null,
        lng: null,
      }),
    ).toBe(true);
  });
});
