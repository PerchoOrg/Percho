/**
 * A community film is not a listing.
 *
 * Owner 2026-08-23, after Bellmoore Park's builder site handed the pipeline 92
 * interior and exterior photos of two specific houses for sale: "it is ok to
 * have photos for multiple houses to give a vibe but not single one even
 * inside designs".
 */

import { describe, expect, it } from 'vitest';
import { LISTING_PHOTO_DROP_REASON, initialVerdict } from './shots';

/** A photo that passes every other gate, so only the scope rule decides. */
const photo = (residential_scope?: string) => ({
  ai_tags: { description: 'x', usable: true, ...(residential_scope ? { residential_scope } : {}) },
  width_px: 1920,
  height_px: 1080,
  storage_path: 'poi/x/y.jpg',
});

describe('initialVerdict — residential scope', () => {
  it('drops one house shot as a portrait', () => {
    expect(initialVerdict(photo('single_home'))).toEqual({
      ok: false,
      reason: LISTING_PHOTO_DROP_REASON,
    });
  });

  it('drops the inside of a home, model or not', () => {
    expect(initialVerdict(photo('home_interior'))).toEqual({
      ok: false,
      reason: LISTING_PHOTO_DROP_REASON,
    });
  });

  it('KEEPS several houses — a streetscape is the neighbourhood', () => {
    expect(initialVerdict(photo('multiple_homes'))).toEqual({ ok: true });
  });

  it('keeps everything that is not residential', () => {
    expect(initialVerdict(photo('none'))).toEqual({ ok: true });
  });

  it('keeps a photo tagged before the field existed', () => {
    // The whole back catalogue is in this state. A missing key must not start
    // rejecting photos that were fine yesterday.
    expect(initialVerdict(photo())).toEqual({ ok: true });
    expect(initialVerdict(photo('nonsense-from-a-model'))).toEqual({ ok: true });
  });

  it('still applies the older gates first', () => {
    expect(initialVerdict({ ...photo('multiple_homes'), storage_path: null })).toMatchObject({
      ok: false,
    });
    expect(
      initialVerdict({
        ai_tags: { usable: false, residential_scope: 'none' },
        width_px: 1920,
        height_px: 1080,
        storage_path: 'p.jpg',
      }),
    ).toEqual({ ok: false, reason: 'tagger-unusable' });
  });
});

describe('initialVerdict — an agent’s own Spotlight photos', () => {
  const agent = (tags: Record<string, unknown>) => ({
    ai_tags: { description: 'x', ...tags },
    width_px: 1600,
    height_px: 1200,
    storage_path: 'poi/x/y.jpg',
    source: 'agent_upload',
  });

  it('keeps what the tagger called unusable and what reads as a listing photo', () => {
    expect(initialVerdict(agent({ usable: false, reason: 'minors in frame' }))).toEqual({
      ok: true,
    });
    expect(initialVerdict(agent({ usable: true, residential_scope: 'home_interior' }))).toEqual({
      ok: true,
    });
  });

  it('still refuses a missing file', () => {
    expect(initialVerdict({ ...agent({ usable: true }), storage_path: null }).ok).toBe(false);
  });

  it('applies the usual rules to every other source', () => {
    expect(initialVerdict({ ...agent({ usable: false }), source: 'google_places' })).toEqual({
      ok: false,
      reason: 'tagger-unusable',
    });
  });
});

describe('initialVerdict — a sight that is itself a house', () => {
  const at = (description: string, display_name: string, primary_type: string) =>
    initialVerdict(
      { ...photo('single_home'), ai_tags: { ...photo('single_home').ai_tags, description } },
      { place: { display_name, primary_type } },
    ).ok;

  it('is shown under its own name', () => {
    const house = 'Historical Cheek-Spruill house exterior seen from the sidewalk';
    expect(at(house, 'Cheek-Spruill House', 'historical_landmark')).toBe(true);
    const hall = 'Exterior view of Barrington Hall, a historic mansion with white columns.';
    expect(at(hall, 'Barrington Hall', 'museum')).toBe(true);
    const herndon = 'The front facade of the historic Herndon Home Museum, a brick mansion.';
    expect(at(herndon, 'Historic Herndon Home Museum', 'museum')).toBe(true);
  });

  it('is still one home when it is not called by the name', () => {
    const porch = 'Exterior view of a historic house featuring a wide front porch.';
    expect(at(porch, 'Roswell Historic District', 'historical_place')).toBe(false);
    const dusk = 'Historical antebellum-style house exterior at twilight.';
    expect(at(dusk, 'Newnan Square.', 'historical_landmark')).toBe(false);
    expect(at('A historic house, now a museum.', 'Historic House Museum', 'museum')).toBe(false);
  });

  it('is still one home in a place that is no sight, or an unknown one', () => {
    const model = 'Exterior of a two-story home at Bellmoore Park.';
    expect(at(model, 'Bellmoore Park', 'housing_complex')).toBe(false);
    expect(initialVerdict(photo('single_home'), { place: null }).ok).toBe(false);
  });
});
