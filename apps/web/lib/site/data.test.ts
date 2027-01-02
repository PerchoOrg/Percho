import type { CityFilm } from '@/lib/cities/detail';
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import type { TourSegment } from '@/lib/feed/tour-segments';
import { tourFigures } from '@percho/shared/glance';
import { describe, expect, it } from 'vitest';
import { pickTours, projectSite } from './data';

const row = (over: Partial<PoolCommunityDTO> & { id: string; slug: string }): PoolCommunityDTO => ({
  name: over.slug,
  city: 'Cumming',
  state: 'GA',
  heroUrl: `https://x/${over.slug}.jpg`,
  ...over,
});

const films = (
  ids: Record<string, string>,
  bodies: Record<string, string> = {},
  seconds: Record<string, number> = {},
) => ({
  byCommunity: new Map(Object.entries(ids)),
  bodyByCommunity: new Map(Object.entries(bodies).map(([id, uid]) => [id, { uid, segments: [] }])),
  secondsByCommunity: new Map(Object.entries(seconds)),
  segmentsByCommunity: new Map(
    Object.keys(ids).map((id) => [id, [{ name: 'The lake', endFraction: 1 } as TourSegment]]),
  ),
  subtitlesByCommunity: new Map(
    Object.keys(ids).map((id) => [id, [{ from: 0, to: 0.1, text: 'You can paddle' }]]),
  ),
});

describe('tourFigures', () => {
  it('prints the price apart and the rest as short phrases', () => {
    expect(
      tourFigures({
        place: { lead: 'Alpharetta, GA' },
        cells: [{ value: '$1M', label: 'median asking price', topic: 'potential' }],
        named: [
          { value: '$690K–$1.9M', label: 'home price range', topic: 'potential' },
          { value: 'A+', label: 'schools', topic: 'schools' },
          { value: '3 min', label: 'to GA-400', topic: 'convenience' },
        ],
      }),
    ).toEqual({ price: '$690K–$1.9M', facts: ['A+ schools', '3 min to GA-400'] });
  });

  it("takes a city's median price, not its people, whose cell has the same topic", () => {
    expect(
      tourFigures({
        place: { lead: 'Suwanee, GA' },
        cells: [
          { value: '$620K', label: 'median price', topic: 'cost' },
          { value: '62 min', label: 'to Atlanta', topic: 'convenience' },
          { value: '86K', label: 'people', topic: 'potential' },
          { value: 'Excellent', label: 'schools', topic: 'schools' },
        ],
      }),
    ).toEqual({ price: '$620K', facts: ['62 min to Atlanta', '86K people', 'Excellent schools'] });
  });

  it('has nothing to print for a place without figures', () => {
    expect(tourFigures(undefined)).toEqual({ price: null, facts: [] });
  });
});

describe('projectSite', () => {
  const rows = [
    row({ id: 'a', slug: 'vickery' }),
    row({ id: 'b', slug: 'windward', city: 'Alpharetta' }),
    row({ id: 'c', slug: 'arden', name: 'Arden on Lanier' }),
    row({ id: 'd', slug: 'fripp-island', city: 'Fripp Island', state: 'SC' }),
    row({ id: 'e', slug: 'no-tour' }),
  ];
  const city = {
    slug: 'suwanee-ga',
    videoUrl: 'https://v/city.m3u8',
    posterUrl: 'https://v/city.jpg',
    segments: [],
    chapters: [],
    place: { name: 'Suwanee', state: 'GA', county: null, lat: null, lng: null, profile: null },
  } as unknown as CityFilm;
  const site = projectSite(
    rows,
    films({ a: 'uid-a', b: 'uid-b', c: 'uid-c', d: 'uid-d' }, { a: 'body-a' }, { a: 61.5 }),
    [city],
  );

  it('lists only the neighborhoods that have a tour', () => {
    expect(site.tours.map((t) => t.slug)).toEqual(['arden', 'fripp-island', 'vickery', 'windward']);
  });

  it('plays the cut without its closing card where there is one', () => {
    expect(site.tours.find((t) => t.slug === 'vickery')?.videoUrl).toContain('body-a');
    expect(site.tours.find((t) => t.slug === 'windward')?.videoUrl).toContain('uid-b');
  });

  it("carries the words and places of the Buyers page's own tour, and of no other", () => {
    const hero = site.tours.find((t) => t.slug === 'windward');
    expect(hero?.app?.subtitles).toEqual([{ from: 0, to: 0.1, text: 'You can paddle' }]);
    expect(hero?.app?.places).toEqual([{ name: 'The lake', until: 1 }]);
    // Its still is the frame the silent tour starts on.
    expect(hero?.posterUrl).toContain(`time=${hero?.app?.from}s`);
    expect(site.tours.filter((t) => t.app)).toHaveLength(1);
  });

  it('says how long a tour runs where its shot list told', () => {
    expect(site.tours.find((t) => t.slug === 'vickery')?.seconds).toBe(61.5);
    expect(site.tours.find((t) => t.slug === 'windward')?.seconds).toBeNull();
  });

  it('carries the city tours', () => {
    expect(site.cityTours).toEqual([
      {
        slug: 'suwanee-ga',
        name: 'Suwanee',
        videoUrl: 'https://v/city.m3u8',
        posterUrl: 'https://v/city.jpg',
      },
    ]);
  });
});

describe('pickTours', () => {
  const tours = projectSite(
    [row({ id: 'a', slug: 'a' }), row({ id: 'b', slug: 'b' }), row({ id: 'c', slug: 'c' })],
    films({ a: '1', b: '2', c: '3' }),
    [],
  ).tours;

  it('keeps the named order and replaces a tour that is gone', () => {
    expect(pickTours(tours, ['c', 'withdrawn', 'a'], 3).map((t) => t.slug)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('gives fewer when there are fewer', () => {
    expect(pickTours(tours, ['c'], 5)).toHaveLength(3);
    expect(pickTours([], ['c'], 5)).toEqual([]);
  });
});
