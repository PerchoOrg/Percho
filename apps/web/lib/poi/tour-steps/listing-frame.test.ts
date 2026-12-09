import { describe, expect, it } from 'vitest';
import { isListingFrame, isPrivatePoolPhoto } from './shots';

// Descriptions the tagger wrote for FMLS gallery photos, rejected or kept by
// hand on the contact sheets of 2026-12-08/09 (phase840).
describe('isListingFrame — what the contact sheets rejected', () => {
  it.each([
    'A residential backyard patio featuring a swimming pool, stone pavers, and outdoor seating, typical of the Rivermoore Park Community amenities.',
    'A residential swimming pool with a hot tub and stone detailing in the Governors Preserve community.',
    'Aerial view of a large lake surrounded by forest with several private boat docks along the shoreline.',
    'Aerial view of a residential neighborhood with an inset photo showing the front facade of a specific home.',
    'Aerial view of a residential neighborhood with heavy tree cover, showing a specific home marked with a location pin.',
    'Aerial view of a residential neighborhood with golf course and homes, specifically highlighting a property on Aldeburgh Ct.',
    'View through a residential window looking out at a golf course and lake in the Windermere community',
    'View of a neighborhood common area and residential homes from a deck',
    'Aerial view of a residential neighborhood in The River Club Community featuring large single-family homes, mature trees, and a private swimming pool.',
    'Exterior facade of Crooked Culture restaurant featuring red brick architecture and signage',
    'Exterior facade of the county courthouse building with surrounding greenery and street intersection in the foreground.',
    "The stone monument entrance sign for John's Creek Walk shopping and lifestyle center.",
  ])('rejects: %s', (description) => {
    expect(isListingFrame(description)).toBe(true);
  });
});

describe('isListingFrame — what the contact sheets kept', () => {
  it.each([
    'Aerial view of a residential community featuring a swimming pool, clubhouse, and surrounding townhouses.',
    'View from a covered viewing deck overlooking two blue tennis courts at a community amenity area.',
    'Aerial view of a community recreation area featuring multiple tennis courts, a pool, and a nearby commercial shopping center.',
    'The gated entrance and guardhouse of the Heritage at Roswell community, surrounded by mature trees.',
    'Aerial view of a residential neighborhood with a central lake and surrounding homes.',
    'A community swimming pool and clubhouse at Harlow Community on a sunny day.',
  ])('keeps: %s', (description) => {
    expect(isListingFrame(description)).toBe(false);
  });
});

describe('isPrivatePoolPhoto (phase840)', () => {
  it('drops the Pool photo of a listing with its own pool, and nothing else', () => {
    expect(isPrivatePoolPhoto({ fmls: { image_of: 'Pool', pool_private: true } })).toBe(true);
    expect(isPrivatePoolPhoto({ fmls: { image_of: 'Pool', pool_private: false } })).toBe(false);
    expect(isPrivatePoolPhoto({ fmls: { image_of: 'Community', pool_private: true } })).toBe(false);
    expect(isPrivatePoolPhoto({ source_page: 'https://example.org' })).toBe(false);
    expect(isPrivatePoolPhoto(null)).toBe(false);
  });
});
