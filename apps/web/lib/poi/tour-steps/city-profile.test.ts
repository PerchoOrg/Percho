import { beforeEach, describe, expect, it, vi } from 'vitest';

const ensurePlaceLinks = vi.fn();
const fetchCityCensus = vi.fn();
const saveStep = vi.fn();
vi.mock('@/lib/communities/find-links', () => ({
  ensurePlaceLinks: (...a: unknown[]) => ensurePlaceLinks(...a),
}));
vi.mock('@/lib/cities/census', () => ({
  fetchCityCensus: (...a: unknown[]) => fetchCityCensus(...a),
}));
vi.mock('./shared', () => ({ saveStep: (...a: unknown[]) => saveStep(...a) }));

import { runCityProfile } from './city-profile';
import type { RunRow, TourDb } from './shared';

const milltown = {
  id: 'c1',
  slug: 'milltown-ga',
  name: 'Milltown',
  state: 'GA',
  county: 'Fulton',
  lat: 33.7,
  lng: -84.4,
  website: 'https://milltownga.gov/',
  boundary: { type: 'Polygon' },
  profile: null,
};
const db = (city: object) => {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: city, error: null }),
  };
  return { from: () => query } as unknown as TourDb;
};
const run = {
  id: 'r1',
  entity_id: 'c1',
  scope: { kind: 'city' },
  status: 'running',
  step_results: { profile: { tagline: 'an earlier one' } },
} as unknown as RunRow;
const REDFIN = 'https://www.redfin.com/city/777/GA/Milltown';

describe('a city’s profile step', () => {
  beforeEach(() => {
    for (const f of [ensurePlaceLinks, fetchCityCensus, saveStep]) f.mockReset();
    // As far as the step is followed here: the figures begin with the census.
    fetchCityCensus.mockRejectedValue(new Error('census asked'));
  });

  it('stops before anything is made for a city whose page would be held', async () => {
    ensurePlaceLinks.mockResolvedValue({
      found: { city: { redfin: null, site: null, district: null } },
      said: ['no page found for Milltown, GA: redfin'],
    });
    const message =
      'the page would not be whole: Tools lack Redfin, Trulia, Homes.com; no page found for Milltown, GA: redfin';
    await expect(runCityProfile(db(milltown), run)).resolves.toEqual({
      error: 'page_incomplete',
      message,
    });
    expect(fetchCityCensus).not.toHaveBeenCalled();
    // On the run, beside what an earlier run of the step stood up.
    expect(saveStep.mock.calls[0]?.slice(2)).toEqual([
      'profile',
      { tagline: 'an earlier one', error: message },
    ]);
  });

  it('goes on to the figures once every link is known, and looks once more for one that was not', async () => {
    ensurePlaceLinks.mockResolvedValue({
      found: { city: { redfin: REDFIN, site: null, district: null } },
      said: [],
    });
    await expect(runCityProfile(db(milltown), run)).resolves.toMatchObject({
      error: 'census_failed',
    });
    expect(ensurePlaceLinks.mock.calls[0]?.slice(1)).toEqual([
      { level: 'city', placeId: 'c1', runId: 'r1' },
      milltown,
      { again: true },
    ]);
  });

  it('stops for a city with no limits stored', async () => {
    ensurePlaceLinks.mockResolvedValue({
      found: { city: { redfin: REDFIN, site: null, district: null } },
      said: [],
    });
    const stopped = await runCityProfile(db({ ...milltown, boundary: null }), run);
    expect(stopped).toMatchObject({ error: 'page_incomplete' });
    expect((stopped as { message: string }).message).toContain('no city limits stored');
  });
});
