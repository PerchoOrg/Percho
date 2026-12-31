import { beforeEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({
  shown: { data: null as unknown, error: null as { message: string } | null },
  basic: null as string | null,
}));

vi.mock('@/lib/supabase/server', () => {
  const query: Record<string, unknown> = {};
  for (const step of ['from', 'select', 'eq', 'not', 'order', 'limit']) query[step] = () => query;
  query.maybeSingle = async () => reads.shown;
  return { createUncachedServiceClient: () => query };
});
vi.mock('@/lib/basic-cards/stills', () => ({
  basicPlace: async () => reads.basic,
  readStills: async () => new Map([['city-id', [{ thumbUrl: 'https://photo/square' }]]]),
}));

const { fetchCityPage } = await import('./city-page');

describe('fetchCityPage', () => {
  beforeEach(() => {
    reads.shown = { data: null, error: null };
    reads.basic = null;
  });

  it('gives a city on show the first frame of its film, small', async () => {
    reads.shown.data = {
      slug: 'alpharetta-ga',
      city_tour_assemblies: [{ cf_stream_uid: 'abc' }],
    };
    const page = await fetchCityPage('Alpharetta', 'GA');
    expect(page?.slug).toBe('alpharetta-ga');
    expect(page?.photo).toMatch(/\/abc\/thumbnails\/thumbnail\.jpg\?.*width=240&height=180/);
  });

  it('gives a city with only a basic card its first photograph', async () => {
    reads.basic = 'city-id';
    expect(await fetchCityPage('Rockmart', 'GA')).toEqual({
      slug: 'rockmart-ga',
      photo: 'https://photo/square',
    });
  });

  it('gives nothing where the city has no page, or could not be read', async () => {
    expect(await fetchCityPage('Fripp Island', 'SC')).toBeUndefined();
    expect(await fetchCityPage(null, 'GA')).toBeUndefined();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    reads.shown.error = { message: 'down' };
    expect(await fetchCityPage('Alpharetta', 'GA')).toBeUndefined();
  });
});
