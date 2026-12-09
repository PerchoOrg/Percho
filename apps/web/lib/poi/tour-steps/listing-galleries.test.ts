/**
 * Which photos of an FMLS listing gallery show the community.
 *
 * Owner 2026-12-03: 「用fmls的照片 并把这个决定写进管线」 — the feed's own
 * `ImageOf` label decides, not a person and not a model.
 */

import type { ResoMedia } from '@/lib/mls/reso-types';
import { describe, expect, it } from 'vitest';
import { pickCommunityMedia, subdivisionFilter } from './listing-galleries';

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
