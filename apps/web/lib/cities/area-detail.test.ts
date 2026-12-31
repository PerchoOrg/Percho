import type { AnyFactRow } from '@/lib/communities/facts-store';
import { describe, expect, it } from 'vitest';
import { areaCitySlugs, areaFactGroups, areaFilm, areaParts, areaUnit } from './area-detail';

const CARD = {
  price: { value: 402500, asOf: '2026-11-01', source: 'Realtor.com, November 2026' },
  commute: { value: 32.4, asOf: '2024', source: 'U.S. Census Bureau, ACS 2024' },
};
const AREA = {
  slug: 'greater-atlanta-ga',
  name: 'Greater Atlanta',
  state: 'GA',
  lat: 33.76,
  lng: -84.42,
};

describe("an area's unit in the feed", () => {
  const film = areaFilm({
    metro_area_id: 'a',
    run_id: 'r',
    cf_stream_uid: 'whole',
    body_stream_uid: 'body',
    ordered_clips: [],
    cues: null,
  });

  it('plays the body cut and shows the whole cut’s poster', () => {
    expect(film?.videoUrl).toContain('body');
    expect(film?.posterUrl).toContain('whole');
  });

  it('is of level "area", with its own slug and never a city’s', () => {
    if (!film) throw new Error('no film');
    const unit = areaUnit(AREA, film, CARD, ['atlanta-ga', 'suwanee-ga']);
    expect(unit).toMatchObject({
      id: 'area:greater-atlanta-ga',
      level: 'area',
      name: 'Greater Atlanta',
      state: 'GA',
      centroid: { lat: 33.76, lng: -84.42 },
      areaSlug: 'greater-atlanta-ga',
      citySlugs: ['atlanta-ga', 'suwanee-ga'],
      communityCount: 0,
      sampleCommunityNames: [],
      stats: {},
    });
    expect(unit).not.toHaveProperty('citySlug');
    // The figures without who says each: that is the page's to print.
    expect(unit?.glance).toEqual({
      place: { lead: 'Greater Atlanta', rest: '' },
      cells: [
        { value: '$403K', label: 'median price', topic: 'cost' },
        { value: '32 min', label: 'avg commute', topic: 'convenience' },
      ],
    });
  });

  it('is none for an area with no centre, or a cut with no video', () => {
    if (!film) throw new Error('no film');
    expect(areaUnit({ ...AREA, lat: null }, film, CARD, [])).toBeNull();
    expect(
      areaUnit({ ...AREA, census_name: 'Atlanta-Sandy Springs' }, film, CARD, []),
    ).toHaveProperty('also', 'Atlanta-Sandy Springs');
    expect(areaUnit(AREA, film, CARD, [])).not.toHaveProperty('citySlugs');
    expect(
      areaFilm({
        metro_area_id: 'a',
        run_id: 'r',
        cf_stream_uid: null,
        body_stream_uid: null,
        ordered_clips: [],
        cues: null,
      }),
    ).toBeNull();
  });
});

const fact = (over: Partial<AnyFactRow>): AnyFactRow =>
  ({
    metro_area_id: 'a',
    answer: 'new',
    asked_by: 'facts',
    found_at: '2026-12-28T08:00:00Z',
    worded_at: '2026-12-28T09:00:00Z',
    side: 'good',
    place: 0,
    line: 'as found',
    why: 'as found',
    source: 'https://example.gov/page',
    topic: 'weather',
    plain_side: null,
    plain_line: 'Summers are long',
    plain_why: 'About 47 days a year reach 90°F.',
    left_out: null,
    dropped_at: null,
    ...over,
  }) as AnyFactRow;

describe("an area's Facts on its page", () => {
  it('are in the page’s groups and order, only the groups that have one', () => {
    const groups = areaFactGroups([
      fact({ topic: 'weather', place: 0 }),
      fact({ topic: 'sides', place: 1, plain_line: 'North is newer' }),
      fact({ topic: 'sides', place: 0, side: 'watch', plain_line: 'Traffic on GA-400' }),
    ]);
    expect(groups.map((g) => g.topic)).toEqual(['sides', 'weather']);
    expect(groups[0]?.good.map((f) => f.line)).toEqual(['North is newer']);
    expect(groups[0]?.watch).toEqual([
      {
        line: 'Traffic on GA-400',
        why: 'About 47 days a year reach 90°F.',
        source: 'https://example.gov/page',
      },
    ]);
  });

  it('take the side the plain words were given', () => {
    const [group] = areaFactGroups([fact({ side: 'good', plain_side: 'watch' })]);
    expect(group?.good).toEqual([]);
    expect(group?.watch).toHaveLength(1);
  });

  it('leave out an older answer, a fact left off, one a reviewer marked, one not worded, one of no group', () => {
    expect(
      areaFactGroups([
        fact({ answer: 'old', found_at: '2026-12-01T00:00:00Z', plain_line: 'Old' }),
        fact({ place: 1, left_out: 'rule' }),
        fact({ place: 2, dropped_at: '2026-12-28T10:00:00Z' }),
        fact({ place: 3, plain_line: null }),
        fact({ place: 4, topic: null }),
        fact({ place: 5, plain_line: 'Kept' }),
      ]).flatMap((g) => [...g.good, ...g.watch].map((f) => f.line)),
    ).toEqual(['Kept']);
  });
});

describe("an area's cities", () => {
  const city = (slug: string, county: string | null, lat: number, state = 'GA') => ({
    slug,
    state,
    county,
    lat,
    lng: -84.42,
  });
  const area = { states: ['GA'], lat: 33.76, lng: -84.42 };

  it('are those in its counties, nearest its centre first', () => {
    expect(
      areaCitySlugs(
        area,
        ['Fulton County', 'Gwinnett County'],
        [
          city('suwanee-ga', 'Gwinnett', 34.05),
          city('atlanta-ga', 'Fulton', 33.76),
          city('macon-ga', 'Bibb', 32.84),
          city('no-county-ga', null, 33.8),
          // Another state's county of the same name.
          city('wauseon-oh', 'Fulton', 41.55, 'OH'),
        ],
      ),
    ).toEqual(['atlanta-ga', 'suwanee-ga']);
  });

  it('are read by county and state in an area of several states', () => {
    expect(
      areaCitySlugs(
        { states: ['NY', 'NJ'], lat: 40.7, lng: -74 },
        ['Kings County, NY', 'Essex County, NJ'],
        [
          city('newark-nj', 'Essex', 40.73, 'NJ'),
          // New York's own Essex County, in the Adirondacks.
          city('lake-placid-ny', 'Essex', 44.28, 'NY'),
        ],
      ),
    ).toEqual(['newark-nj']);
  });

  it('are none before its counties are named, or with no centre', () => {
    const cities = [city('atlanta-ga', 'Fulton', 33.76)];
    expect(areaCitySlugs(area, undefined, cities)).toEqual([]);
    expect(areaCitySlugs({ ...area, lat: null }, ['Fulton County'], cities)).toEqual([]);
  });
});

describe("an area's parts", () => {
  const parts = [
    {
      name: 'North, along GA-400',
      known_for: 'Office campuses and subdivisions.',
      cities: ['Roswell', 'Alpharetta', 'Vancouver'],
      homes: '$575K–$702K',
    },
  ];

  it('link a city only where Percho has its page, in one of the area’s states', () => {
    expect(
      areaParts(parts, { state: 'GA', states: ['GA'] }, [
        { slug: 'alpharetta-ga', name: 'Alpharetta', state: 'GA' },
        // A city of the same name in a state the area is not in.
        { slug: 'roswell-nm', name: 'Roswell', state: 'NM' },
      ]),
    ).toEqual([
      {
        name: 'North, along GA-400',
        knownFor: 'Office campuses and subdivisions.',
        cities: [
          { name: 'Roswell' },
          { name: 'Alpharetta', slug: 'alpharetta-ga' },
          { name: 'Vancouver' },
        ],
      },
    ]);
  });

  it('take the area’s own state first where two of its states have the name', () => {
    const [part] = areaParts(parts, { state: 'OR', states: ['WA', 'OR'] }, [
      { slug: 'vancouver-wa', name: 'Vancouver', state: 'WA' },
      { slug: 'vancouver-or', name: 'vancouver', state: 'OR' },
    ]);
    expect(part?.cities[2]).toEqual({ name: 'Vancouver', slug: 'vancouver-or' });
  });
});
