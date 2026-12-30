import { hasPeople, tooNear } from '@/lib/cities/area-picture';
import type { AreaPlace } from '@/lib/cities/area-research';
import type { PoolPhoto } from '@/lib/cities/photo-pool';
import { describe, expect, it } from 'vitest';
import { budgetCities, lentPlaces } from './area-homes';
import {
  PLACE_PICTURES,
  areaOpenings,
  areaPageFacts,
  areaScriptPlaces,
  areaScriptPrompt,
  keptPhotographs,
  openOnAView,
  overKeptPhotographs,
  reopened,
  settleAreaLines,
  showsDwellings,
} from './area-script';
import { strongOf, timeCallouts, unhurried } from './city-script';

const photo = (n: number, poi: string, over: Partial<PoolPhoto> = {}): PoolPhoto => ({
  id: `${String(n).padStart(8, '0')}-0000-0000-0000-000000000000`,
  poiId: poi,
  placeId: `g-${poi}`,
  place: poi,
  bucket: 'civic',
  placeType: 'park',
  width: 2000,
  height: 1500,
  score: 1 - n / 1000,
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
    expect(prompt).toContain('00000001 [1.00]: photo 1 of Square');
    expect(prompt).toContain('The average trip is 32 minutes. [card: 32 min] (ACS 2024)');
    expect(prompt).toContain('Most of it is not Atlanta.');
    expect(prompt).toContain(`nor ${PLACE_PICTURES} of it in the whole film`);
    expect(prompt).toContain('Never say who lives in a place');
  });

  it('tells fourteen lines: two of schools by the state’s figures, the work first under commute, two of weather', () => {
    const prompt = areaScriptPrompt({
      area: 'Greater Atlanta',
      state: 'GA',
      research: {
        site: null,
        opening: null,
        parts: [
          {
            name: 'North',
            cities: ['Roswell'],
            known_for: 'Offices.',
            homes: '$640K–$700K',
            jobs: ['Perimeter Center'],
            rail: 'none',
            miles: 22,
          },
        ],
        schools: {
          run: 'Eleven counties have 15 districts.',
          measure: 'SAT average, class of 2025',
          state: { figure: '1,029' },
          districts: [
            { name: 'Atlanta Public Schools', figure: '939' },
            { name: 'Forsyth County Schools', part: 'North', figure: '1,178' },
          ],
        },
        facts: [],
        places: [],
      },
      places: areaScriptPlaces([place('Square', 'where')], pool),
    });
    expect(prompt).toContain('Fourteen lines: five for "where"');
    expect(prompt).toContain('three for "living"');
    // What is asked of a part reaches the writer under its sentence.
    expect(prompt).toContain('homes $640K–$700K');
    expect(prompt).toContain('jobs at Perimeter Center');
    expect(prompt).toContain('22 miles from the core');
    // The schools are facts of "where", the highest district first; the lines never rank them.
    expect(prompt).toContain('Eleven counties have 15 districts. (SAT average, class of 2025)');
    expect(prompt.indexOf('Forsyth County Schools (North): 1,178')).toBeLessThan(
      prompt.indexOf('Atlanta Public Schools: 939'),
    );
    expect(prompt).toContain("never a district whose figure is under the state's");
    expect(prompt).toContain('commute: line one, where the work is');
    // A leaning, not a rule: nothing refuses a picture for it.
    expect(prompt).toContain('a picture taken through glass tends to carry its reflections');
    expect(prompt).toContain('lean to the first');
    expect(prompt).toContain("living: lines one and two, the year's weather");
  });
});

describe('a place’s best wide view', () => {
  it('is offered in place of the photograph its scene lists first, when that one has the lower mark', () => {
    const pool = [
      photo(1, 'Bridge', {
        description: 'night view of parked cars and the skyline',
        score: 0.9,
        scene: 's',
        sceneRank: 1,
      }),
      photo(2, 'Bridge', {
        description: 'A wide view of the skyline at sunset',
        score: 0.95,
        scene: 's',
        sceneRank: 2,
      }),
      photo(3, 'Bridge', {
        description: 'Motorcycles on the bridge',
        score: 0.8,
        scene: 't',
        sceneRank: 1,
      }),
    ];
    const [bridge] = areaScriptPlaces([place('Bridge', 'where')], pool);
    expect(bridge?.photos.map((p) => p.id.slice(0, 8))).toEqual(['00000002', '00000003']);
    expect(areaOpenings(bridge ? [bridge] : []).map((p) => p.id.slice(0, 8))).toEqual(['00000002']);
  });

  it('changes nothing for a place whose offered photographs hold it already', () => {
    const pool = [
      photo(1, 'Park', {
        description: 'Panoramic view of the lake',
        score: 1,
        scene: 's',
        sceneRank: 1,
      }),
      photo(2, 'Park', { description: 'A bench', score: 0.9 }),
    ];
    const [park] = areaScriptPlaces([place('Park', 'where')], pool);
    expect(park?.photos.map((p) => p.id.slice(0, 8))).toEqual(['00000001', '00000002']);
  });
});

describe('the Facts of an area’s page, for its script', () => {
  const row = (topic: string | null, side: 'good' | 'watch', place: number, over = {}) => ({
    metro_area_id: 'a',
    answer: 'one',
    asked_by: 'facts' as const,
    found_at: '2026-12-28T08:00:00Z',
    side,
    place,
    line: `${topic} ${side} ${place}`,
    why: 'Why.',
    source: 'https://www.ncei.noaa.gov/access/x',
    topic: topic as never,
    plain_side: side,
    plain_line: `${topic} ${side} ${place}`,
    plain_why: 'Why.',
    left_out: null,
    worded_at: '2026-12-28T08:00:00Z',
    ...over,
  });

  it('are the newest answer’s printable ones, under the chapter their group is told in', () => {
    const facts = areaPageFacts([
      row('weather', 'watch', 0),
      row('work', 'good', 1),
      row('sides', 'good', 0),
      row('costs', 'watch', 1, { left_out: 'rule' }),
      row('life', 'good', 2, { dropped_at: '2026-12-28T09:00:00Z' }),
      row(null, 'good', 3),
      row('homes', 'good', 0, { answer: 'old', found_at: '2026-12-25T00:00:00Z' }),
    ]);
    expect(facts.map((f) => [f.chapter, f.side, f.line])).toEqual([
      ['where', 'good', 'sides good 0'],
      ['commute', 'good', 'work good 1'],
      ['living', 'watch', 'weather watch 0'],
    ]);
    expect(facts[0]?.source).toBe('ncei.noaa.gov');
  });

  it('are put to the writer by chapter, with when a trade-off may be said; none, and the prompt says nothing of a page', () => {
    const research = { site: null, opening: null, parts: [], facts: [], places: [] };
    const places = areaScriptPlaces([place('Square', 'where')], [photo(1, 'Square')]);
    const with_ = areaScriptPrompt({
      area: 'Greater Atlanta',
      state: 'GA',
      research,
      places,
      page: areaPageFacts([row('weather', 'watch', 0), row('sides', 'good', 0)]),
    });
    expect(with_).toContain("WHAT THE AREA'S PAGE SAYS — its Facts, by chapter");
    expect(with_).toContain('  − weather watch 0 — Why. (ncei.noaa.gov)');
    expect(with_).toContain('  + sides good 0 — Why. (ncei.noaa.gov)');
    expect(with_).toContain("a − is said only where a chapter's own question is about it");
    expect(with_).toContain(
      'In at least four of the five chapters, one line carries something of these',
    );
    expect(
      areaScriptPrompt({ area: 'Greater Atlanta', state: 'GA', research, places }),
    ).not.toContain("THE AREA'S PAGE");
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

describe("the places of a city's film, lent to its area", () => {
  const clips = [
    { photo_id: 'a1', poi_id: 'green', poi_name: 'Town Center Park', bucket: 'overview' },
    { photo_id: 'a2', poi_id: 'green', poi_name: 'Town Center Park', bucket: 'events' },
    { photo_id: 'b1', poi_id: 'trail', poi_name: 'Suwanee Creek Greenway', bucket: 'outdoor' },
    { photo_id: 'c1', poi_id: 'homes', poi_name: 'Greystone Community', bucket: 'homes' },
    { photo_id: 'd1', poi_id: 'view', poi_name: '', bucket: 'overview' },
  ];

  it('are those it shows most, under the area chapter each belongs to', () => {
    expect(lentPlaces('Suwanee', clips, 3)).toEqual([
      {
        poi_id: 'green',
        name: 'Town Center Park',
        city: 'Suwanee',
        chapter: 'where',
        photos: ['a1', 'a2'],
      },
      {
        poi_id: 'trail',
        name: 'Suwanee Creek Greenway',
        city: 'Suwanee',
        chapter: 'living',
        photos: ['b1'],
      },
      { poi_id: 'homes', name: 'Greystone', city: 'Suwanee', chapter: 'budget', photos: ['c1'] },
    ]);
    // A shot of the city itself is named for the city.
    expect(lentPlaces('Suwanee', clips).at(-1)?.name).toBe('Suwanee');
  });

  it('are offered with the photographs the film shows first, and once', () => {
    const pool = [photo(1, 'green'), photo(2, 'green'), photo(3, 'green'), photo(4, 'Square')];
    const shown = pool[2]?.id as string;
    const places = areaScriptPlaces(
      [place('Square', 'where')],
      pool,
      [],
      [
        {
          poi_id: 'green',
          name: 'Town Center Park',
          city: 'Suwanee',
          chapter: 'where',
          photos: [shown],
        },
        { poi_id: 'Square', name: 'Square again', city: 'Marietta', chapter: 'where', photos: [] },
      ],
    );
    expect(places.map((p) => p.name)).toEqual(['Square', 'Town Center Park']);
    expect(places[1]?.photos[0]?.id).toBe(shown);
  });
});

describe("a place's good pictures", () => {
  it('are those the tagger marks 0.8 and up; its best alone when it has none', () => {
    const own = [
      photo(1, 'P', { score: 0.6 }),
      photo(2, 'P', { score: 0.9 }),
      photo(3, 'P', { score: 0.7 }),
    ];
    expect(strongOf(own).map((p) => p.score)).toEqual([0.9]);
    expect(strongOf([own[0] as PoolPhoto, own[2] as PoolPhoto]).map((p) => p.score)).toEqual([0.7]);
    expect(strongOf([])).toEqual([]);
  });
});

describe('a Budget place', () => {
  it('is shown by its homes from outside — houses, towers, rows — never its lounge', () => {
    expect(showsDwellings('Aerial view of high-rise condominium towers in Bellevue')).toBe(true);
    expect(showsDwellings('A row of townhomes along a residential street')).toBe(true);
    expect(showsDwellings('Modern residential amenity lounge with waterfront views')).toBe(false);
    expect(showsDwellings('A wooden boardwalk along a river')).toBe(false);
  });

  it("is not offered a chain store's front, nor a development's lobby", () => {
    const pool = [
      photo(1, 'Village', {
        description: 'Exterior view of a Starbucks Coffee with outdoor seating',
      }),
      photo(2, 'Village', { description: 'A fountain plaza between low shop fronts at dusk' }),
      photo(3, 'Towers', { description: 'A stylish lobby with leather sofas' }),
    ];
    const places = areaScriptPlaces([place('Village', 'costs'), place('Towers', 'budget')], pool);
    expect(places.map((p) => [p.name, p.photos.map((ph) => ph.id.slice(0, 8))])).toEqual([
      ['Village', ['00000002']],
    ]);
  });
});

describe("an area film's pace and cards", () => {
  const shot = (n: number, said?: string) => ({
    photo: String(n).padStart(8, '0'),
    ...(said ? { callout: { type: 'stat', big: said, label: 'x', said } } : {}),
  });

  const timed = (lines: Parameters<typeof timeCallouts>[0]) =>
    timeCallouts(lines, () => null, 'Greater Atlanta');

  it('shows no more pictures than a line gives time to look at, and keeps their cards', () => {
    const [line] = unhurried([
      {
        chapter: 'where',
        say: 'Six million people live here.',
        shots: [shot(1), shot(2), shot(3, 'six'), shot(4)],
      },
    ]);
    expect(line?.shots?.map((s) => s.photo)).toEqual(['00000001', '00000002']);
    expect(line?.shots?.[0]?.callout).toMatchObject({ said: 'six' });
  });

  it('prints cards in the order the line says them', () => {
    const [line] = timed([
      {
        chapter: 'budget',
        say: 'Marietta’s typical home costs around $460,000. Farther north, Roswell reaches $640,000 and Alpharetta $700,000.',
        shots: [shot(1, '$700,000'), shot(2, '$460,000'), shot(3, '$640,000')],
      },
    ]);
    expect(line?.shots?.map((s) => s.callout?.big)).toEqual(['$460,000', '$640,000', '$700,000']);
    expect(line?.shots?.[0]?.callout).not.toHaveProperty('said');
  });

  it('leaves out a card whose words the line does not say', () => {
    const [line] = timed([
      { chapter: 'costs', say: 'No tax on wages.', shots: [shot(1, '4.99'), shot(2)] },
    ]);
    expect(line?.shots?.some((s) => s.callout)).toBe(false);
  });
});

describe("an area film's opening", () => {
  const places = [
    {
      name: 'Bridge',
      city: 'Atlanta',
      chapter: 'where' as const,
      shows: '',
      photos: [
        photo(1, 'Bridge', { description: 'A wide view of the skyline', score: 0.9 }),
        photo(2, 'Bridge', { description: 'Visitors sitting on a wall', score: 0.95 }),
      ],
    },
    {
      name: 'Park',
      city: 'Atlanta',
      chapter: 'where' as const,
      shows: '',
      photos: [
        photo(3, 'Park', { description: 'Panoramic view of the lake and skyline', score: 1 }),
      ],
    },
  ];
  const shot = (n: number) => ({ photo: String(n).padStart(8, '0') });

  it('is a wide view of the sight research names first, whatever mark another sight’s has', () => {
    // The park's view has the higher mark; the bridge is named first.
    expect(areaOpenings(places).map((p) => p.id.slice(0, 8))).toEqual(['00000001']);
    // A first sight with no wide view gives way to the next.
    const [bridge, park] = places;
    const none = { ...bridge, photos: bridge?.photos.slice(1) ?? [] } as (typeof places)[number];
    expect(
      areaOpenings([none, park as (typeof places)[number]]).map((p) => p.id.slice(0, 8)),
    ).toEqual(['00000003']);
  });

  it('is sharp and taken by day where a sight has such a view (phase1438)', () => {
    const [bridge, park] = places as [(typeof places)[number], (typeof places)[number]];
    const of = (description: string, size: object) => ({
      ...bridge,
      photos: [{ ...(bridge.photos[0] as PoolPhoto), description, ...size }],
    });
    const ids = (first: (typeof places)[number]) =>
      areaOpenings([first, park]).map((p) => p.id.slice(0, 8));
    // A skyline at sunset, or one 608 pixels across once cut upright, gives way to the next sight's.
    expect(ids(of('A wide view of the skyline at sunset', {}))).toEqual(['00000003']);
    expect(ids(of('A wide view of the skyline', { width: 1616, height: 1080 }))).toEqual([
      '00000003',
    ]);
    // Where no sight has a clear one, the first sight's best opens it, as before.
    expect(
      areaOpenings([of('A wide view of the skyline at sunset', {})]).map((p) => p.id.slice(0, 8)),
    ).toEqual(['00000001']);
  });

  it('is put in front when the draft opens on something else, and shown once', () => {
    const lines = openOnAView(
      [
        { chapter: 'where', say: 'One.', shots: [shot(2), shot(3)] },
        { chapter: 'where', say: 'Two.', shots: [shot(1)] },
      ],
      areaOpenings(places),
    );
    expect(lines.map((l) => l.shots?.map((s) => s.photo))).toEqual([
      ['00000001', '00000002', '00000003'],
    ]);
  });

  it('takes the first picture’s place and its card on lines kept as written, and nothing else moves', () => {
    const card = { type: 'stat', big: '6.5 million' };
    const kept = [
      { chapter: 'where', say: 'One.', shots: [{ ...shot(3), callout: card }, shot(2)] },
      { chapter: 'where', say: 'Two.', shots: [shot(1), shot(4)] },
      { chapter: 'living', say: 'Three.', shots: [shot(5)] },
    ];
    expect(reopened(kept, areaOpenings(places))).toEqual([
      { chapter: 'where', say: 'One.', shots: [{ ...shot(1), callout: card }, shot(2)] },
      // The view was under this line: it is shown once, in front.
      { chapter: 'where', say: 'Two.', shots: [shot(4)] },
      { chapter: 'living', say: 'Three.', shots: [shot(5)] },
    ]);
    // Lines that open on the view already are left as they are.
    const fine = [{ chapter: 'where', say: 'One.', shots: [shot(1), shot(2)] }];
    expect(reopened(fine, areaOpenings(places))).toEqual(fine);
  });

  it('is left alone when the draft already opens on one', () => {
    const draft = [{ chapter: 'where', say: 'One.', shots: [shot(1), shot(2)] }];
    expect(openOnAView(draft, areaOpenings(places))).toEqual(draft);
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

describe('a film told again over its own photographs (phase1429)', () => {
  const kept = [
    {
      chapter: 'budget',
      say: 'old words',
      shots: [
        { photo: 'aaaaaaaa', callout: { type: 'stat', big: '$230K', label: 'x' } },
        { photo: 'bbbbbbbb' },
      ],
    },
    { chapter: 'costs', say: 'old words too', shots: [{ photo: 'cccccccc' }] },
  ] as never;

  it('tells the writer each line’s photographs, in order, with the place each shows', () => {
    const said = keptPhotographs(kept, new Map([['aaaaaaaa', { place: 'East Point' }]]) as never);
    expect(said).toContain('THE PHOTOGRAPHS ARE ALREADY CHOSEN');
    expect(said).toContain('1. [budget] aaaaaaaa (East Point) · bbbbbbbb');
    expect(said).toContain('2. [costs] cccccccc');
  });

  it('keeps the film’s pictures and chapters whatever the writer sent, with the writer’s words and cards', () => {
    const card = { type: 'stat', big: '$230K–$700K', label: 'typical home', said: '$230,000' };
    const over = overKeptPhotographs(
      [
        {
          chapter: 'where',
          say: 'From $230,000 to $700,000.',
          shots: [{ photo: 'zzzzzzzz', callout: card }],
        },
        { chapter: 'costs', say: 'No figure here.', shots: [] },
      ] as never,
      kept,
    );
    expect(over?.map((l) => l.chapter)).toEqual(['budget', 'costs']);
    expect(over?.[0]?.shots?.map((s) => s.photo)).toEqual(['aaaaaaaa', 'bbbbbbbb']);
    expect(over?.[0]?.shots?.[0]?.callout).toEqual(card);
    expect(over?.[0]?.say).toBe('From $230,000 to $700,000.');
    // A draft with a line more or fewer is not this film's.
    expect(overKeptPhotographs([{ say: 'one', shots: [] }] as never, kept)).toBeNull();
  });
});

describe('a picture taken too near for an area (phase1441)', () => {
  it('is a room or a few people at a stall, never a view of the place', () => {
    for (const near of [
      'A wide shot of a produce stall at the Atlanta State Farmers Market',
      'An interior view of a vibrant public market, showing produce displays and patrons shopping',
      'Orchestra class in session at Discovery High School',
      'A playground area in Decatur Legacy Park featuring modern climbing structures',
    ])
      expect(tooNear(near)).toBe(true);
    for (const view of [
      'Stone steps and terrace overlooking the Atlanta city skyline from Piedmont Park',
      'MARTA train at North Springs subway station platform',
      'Exterior view of Ponce City Market brick building under a clear sky',
      'Aerial view of a suburban residential neighborhood street',
    ])
      expect(tooNear(view)).toBe(false);
  });
});

describe('an area film shows no people (phase1445)', () => {
  it('knows a picture with anyone in it by its description', () => {
    for (const d of [
      'Main entrance courtyard of the Ponce City Market shopping center with a pedestrian walking toward it',
      'A view of the Phillip Beard Stadium field and adjacent school building during a football game',
      'An outdoor amphitheatre venue at dusk, showing the stage structure and a crowd',
      'A sunny day at a public park splash pad with water features and children playing',
    ])
      expect(hasPeople(d)).toBe(true);
    for (const d of [
      'Stone steps and terrace overlooking the Atlanta city skyline from Piedmont Park',
      'MARTA train at North Springs subway station platform',
      'Aerial view of a suburban residential neighborhood street featuring modern single-family homes.',
      'A dirt trail leading through lush trees toward a calm, wide river.',
    ])
      expect(hasPeople(d)).toBe(false);
  });

  it('takes the Curator’s reading once a photograph has one: people in front', () => {
    const quiet = 'Exterior view of Ponce City Market brick building under a clear sky';
    expect(hasPeople(quiet, { people_prominence: 'foreground' })).toBe(true);
    // Further off in a wide view is not people in the picture.
    expect(hasPeople(quiet, { people_prominence: 'midground' })).toBe(false);
    expect(hasPeople(quiet, { people_prominence: 'background' })).toBe(false);
    expect(tooNear('The interior corridor of Ponce City Market food hall')).toBe(true);
  });
});
