import { describe, expect, it } from 'vitest';
import { type CityRowOfArea, areaRowOf, areasAmong, asAreaRow, boardAsArea } from './area-move';

const city = (over: Partial<CityRowOfArea> = {}): CityRowOfArea => ({
  id: '24d2ef20-acae-4531-8be6-f614e2b2a07d',
  slug: 'greater-atlanta-ga',
  name: 'Greater Atlanta',
  state: 'GA',
  county: null,
  lat: 33.749,
  lng: -84.388,
  geo_unit_id: 'area:greater-atlanta-ga',
  website: null,
  description: 'Where to live, what it costs.',
  highlights: [],
  cover_storage_path: null,
  profile: { film: { lines: [{ say: 'a line' }] } },
  page_data: null,
  boundary: null,
  status: 'inactive',
  created_at: '2026-12-24T23:10:00Z',
  updated_at: '2026-12-25T04:30:00Z',
  ...over,
});

describe('the move of the areas out of `cities` (phase1303)', () => {
  it('takes the rows marked as areas and no city', () => {
    const rows = [
      city(),
      city({ id: 'c2', slug: 'suwanee-ga', geo_unit_id: 'city:suwanee-ga' }),
      city({ id: 'c3', slug: 'roswell-ga-preview', geo_unit_id: null }),
    ];
    expect(areasAmong(rows).map((r) => r.slug)).toEqual(['greater-atlanta-ga']);
  });

  it('keeps an area’s id, script and dates, and drops the geo unit that marked it', () => {
    const row = areaRowOf(city());
    expect(row).toMatchObject({
      id: '24d2ef20-acae-4531-8be6-f614e2b2a07d',
      slug: 'greater-atlanta-ga',
      name: 'Greater Atlanta',
      state: 'GA',
      states: ['GA'],
      status: 'inactive',
      profile: { film: { lines: [{ say: 'a line' }] } },
      created_at: '2026-12-24T23:10:00Z',
    });
    expect('geo_unit_id' in row).toBe(false);
  });

  it('makes a run, a place, a ruling or a cut the area’s own, every other column as it was', () => {
    expect(
      asAreaRow({ id: 'r1', city_id: 'a1', status: 'tagging', step_results: { photos: {} } }),
    ).toEqual({ id: 'r1', metro_area_id: 'a1', status: 'tagging', step_results: { photos: {} } });
    expect(
      asAreaRow({
        city_id: 'a1',
        poi_photo_id: 'p1',
        status: 'rejected',
        rejection_reason: 'dark',
      }),
    ).toEqual({
      metro_area_id: 'a1',
      poi_photo_id: 'p1',
      status: 'rejected',
      rejection_reason: 'dark',
    });
  });

  it('turns a board into an area’s by the three columns its checks pair', () => {
    expect(boardAsArea('a1')).toEqual({ kind: 'area', city_id: null, metro_area_id: 'a1' });
  });
});
