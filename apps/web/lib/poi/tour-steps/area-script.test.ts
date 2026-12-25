import type { AreaPlace } from '@/lib/cities/area-research';
import type { PoolPhoto } from '@/lib/cities/photo-pool';
import { describe, expect, it } from 'vitest';
import { budgetCities } from './area-homes';
import { PLACE_PICTURES, areaScriptPlaces, areaScriptPrompt, settleAreaLines } from './area-script';

const photo = (n: number, poi: string, over: Partial<PoolPhoto> = {}): PoolPhoto => ({
  id: `${String(n).padStart(8, '0')}-0000-0000-0000-000000000000`,
  poiId: poi,
  placeId: `g-${poi}`,
  place: poi,
  bucket: 'civic',
  placeType: 'park',
  width: 2000,
  height: 1500,
  score: 10 - n / 100,
  description: `photo ${n} of ${poi}`,
  source: 'google',
  usable: true,
  ...over,
});
const place = (name: string, chapter: AreaPlace['chapter'], found = true): AreaPlace => ({
  name,
  city: 'Marietta',
  state: 'GA',
  chapter,
  shows: `${name} as it is.`,
  place_id: found ? `g-${name}` : null,
});

describe('the places an area script may show', () => {
  const pool = [
    photo(1, 'Square'),
    photo(2, 'Square'),
    photo(3, 'Square', { usable: false, why: 'people in the picture' }),
    photo(4, 'Station'),
  ];

  it('are the researched places the map found, with their usable photos', () => {
    const places = areaScriptPlaces(
      [
        place('Square', 'where'),
        place('Station', 'commute'),
        place('Lake', 'living'),
        place('Lost', 'costs', false),
      ],
      pool,
    );
    expect(places.map((p) => [p.name, p.photos.length])).toEqual([
      ['Square', 2],
      ['Station', 1],
    ]);
  });

  it('are put to the writer with their photos, the facts by chapter, and the rules', () => {
    const prompt = areaScriptPrompt({
      area: 'Greater Atlanta',
      state: 'GA',
      research: {
        site: null,
        opening: 'Most of it is not Atlanta.',
        parts: [{ name: 'North', cities: ['Roswell'], known_for: 'Offices.' }],
        facts: [
          {
            chapter: 'commute',
            fact: 'The average trip is 32 minutes.',
            figure: '32 min',
            source: 'ACS 2024',
          },
        ],
        places: [],
      },
      places: areaScriptPlaces([place('Square', 'where')], pool),
    });
    expect(prompt).toContain('00000001: photo 1 of Square');
    expect(prompt).toContain('The average trip is 32 minutes. [card: 32 min] (ACS 2024)');
    expect(prompt).toContain('Most of it is not Atlanta.');
    expect(prompt).toContain(`no more than ${PLACE_PICTURES} photographs of one place`);
    expect(prompt).toContain('Never say who lives in a place');
  });
});

describe("an area's Budget homes", () => {
  const research = {
    site: null,
    opening: null,
    parts: [{ name: 'East', cities: ['Decatur', 'Conyers'], known_for: '' }],
    facts: [
      {
        chapter: 'budget' as const,
        fact: 'Homes are about $290,000 in Conyers.',
        source: 'Zillow',
      },
      { chapter: 'budget' as const, fact: 'And $460,000 in Marietta.', source: 'Zillow' },
      { chapter: 'living' as const, fact: 'Suwanee has a park.', source: 'City' },
    ],
    places: [
      { name: 'Avalon', city: 'Alpharetta', state: 'GA', chapter: 'budget' as const, shows: '' },
      { name: 'Town Green', city: 'Suwanee', state: 'GA', chapter: 'living' as const, shows: '' },
      { name: 'Glover Park', city: 'Marietta', state: 'GA', chapter: 'where' as const, shows: '' },
    ],
  };

  it("come from the cities its facts name and its places stand in, in the facts' order", () => {
    expect(budgetCities(research)).toEqual(['Conyers', 'Marietta', 'Alpharetta']);
  });

  it('are offered only by their photographs of homes', () => {
    const pool = [
      photo(1, 'gallery', { description: 'Aerial view of homes and rooftops along a cul-de-sac' }),
      photo(2, 'gallery', { description: 'The community pool and clubhouse' }),
    ];
    const places = areaScriptPlaces([], pool, [
      { poi_id: 'gallery', name: 'Wesley Lakes', city: 'McDonough' },
    ]);
    expect(places).toHaveLength(1);
    expect(places[0]?.chapter).toBe('budget');
    expect(places[0]?.photos.map((p) => p.id.slice(0, 8))).toEqual(['00000001']);
    expect(
      areaScriptPlaces([], pool.slice(1), [{ poi_id: 'gallery', name: 'W', city: 'M' }]),
    ).toEqual([]);
  });
});

describe("a draft settled into an area film's lines", () => {
  const pool = [1, 2, 3, 4, 5]
    .map((n) => photo(n, 'Square'))
    .concat(photo(6, 'Station'), photo(7, 'Lake'));
  const byShort = new Map(pool.map((p) => [p.id.slice(0, 8), p]));
  const shot = (n: number) => ({ photo: String(n).padStart(8, '0') });

  it('keeps three pictures of a place, each photograph once, and only those offered', () => {
    const { lines, notes } = settleAreaLines(
      [
        { chapter: 'where', say: 'One.', shots: [shot(1), shot(2), shot(3)] },
        { chapter: 'where', say: 'Two.', shots: [shot(4), shot(1), shot(6), shot(99)] },
      ],
      byShort,
    );
    expect(lines.map((l) => l.shots?.map((s) => s.photo))).toEqual([
      ['00000001', '00000002', '00000003'],
      ['00000006'],
    ]);
    expect(notes).toHaveLength(3);
  });

  it("tells a chapter together, in the film's order, and drops a line left with no picture", () => {
    const { lines } = settleAreaLines(
      [
        { chapter: 'living', say: 'Lake.', shots: [shot(7)] },
        { chapter: 'where', say: 'Square.', shots: [shot(1)] },
        { chapter: 'history', say: 'Still where.', shots: [shot(2)] },
        { chapter: 'commute', say: 'No picture.', shots: [shot(98)] },
        { chapter: 'commute', say: 'Station.', shots: [shot(6)] },
      ],
      byShort,
    );
    expect(lines.map((l) => [l.chapter, l.say])).toEqual([
      ['where', 'Square.'],
      ['where', 'Still where.'],
      ['commute', 'Station.'],
      ['living', 'Lake.'],
    ]);
  });
});
