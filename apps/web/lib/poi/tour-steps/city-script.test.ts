import { jsonIn } from '@/lib/cities/ask';
import type { PoolPhoto } from '@/lib/cities/photo-pool';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import { describe, expect, it } from 'vitest';
import type { PhotoView } from '../photo-view';
import {
  MAX_FILM_CARDS,
  type ScriptPlace,
  addCallouts,
  cardOffClosing,
  cityViewProblems,
  cityViews,
  closingProblems,
  closingReserve,
  commuteFromANeighbourhood,
  commutePictures,
  commuteViews,
  directedBeats,
  figuresIn,
  fillStills,
  fitCallout,
  homesFirst,
  isWideView,
  lineToDrop,
  longLines,
  offeredPhotos,
  openingByView,
  openingPhotos,
  openingProblems,
  opensAFilm,
  orderBySaying,
  ordersToAvoid,
  paceCards,
  paceProblems,
  placeProblems,
  schoolsRule,
  scriptPlaces,
  scriptPrompt,
  seenWide,
  settleEnds,
  shapeProblems,
  showsHomes,
  storedLine,
  threeAPlace,
  timeCallouts,
  twoAPlace,
  unknownFigures,
  unnamedPlaces,
  withClosing,
  withPictures,
  withShownSchools,
} from './city-script';

describe('figuresIn', () => {
  it('reads figures with their separators closed, and skips single digits', () => {
    expect(figuresIn('$567,100 in 2024, 1.7× the state, #3')).toEqual(['567100', '2024', '1.7']);
  });
});

describe('unknownFigures', () => {
  const facts = {
    stats: [{ value: '92,833' }],
    history: [{ year: '1854' }],
    compare: { city: { display: '$567,100' } },
  };
  it('passes figures the facts hold, in a line or on a callout', () => {
    expect(
      unknownFigures(
        [
          {
            say: 'Roswell was incorporated in 1854.',
            shots: [{ photo: 'aaaaaaaa', callout: { big: '92,833', label: 'residents' } }],
          },
        ],
        facts,
      ),
    ).toEqual([]);
  });
  it('names a figure the facts do not hold', () => {
    expect(unknownFigures([{ say: 'Founded in 1836, it has 95,000 people.' }], facts)).toEqual([
      'line 1 states 1836, which is not in the facts',
      'line 1 states 95000, which is not in the facts',
    ]);
  });
});

describe('jsonIn', () => {
  it('finds the object in a fenced or a bare answer', () => {
    expect(jsonIn('Here it is:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonIn('{"a":{"b":2}} trailing')).toEqual({ a: { b: 2 } });
    expect(jsonIn('no object')).toBeNull();
  });
  it('drops a backslash JSON does not know, keeps the ones it does (phase1022.9)', () => {
    expect(jsonIn(String.raw`{"fact":"Gainesville\'s daytime population"}`)).toEqual({
      fact: "Gainesville's daytime population",
    });
    expect(jsonIn(String.raw`{"a":"line\nnext \"q\" C:\\dir \u00e9 x\'y"}`)).toEqual({
      a: 'line\nnext "q" C:\\dir é x\'y',
    });
  });
});

describe('scriptPlaces', () => {
  const photo = (id: string, over: Partial<PoolPhoto> = {}): PoolPhoto => ({
    id,
    poiId: 'poi-mill',
    placeId: 'g-mill',
    place: 'Old Mill Park',
    bucket: 'outdoor',
    placeType: 'park',
    width: 1600,
    height: 1200,
    score: 0.5,
    description: `photo ${id}`,
    source: 'google_places',
    usable: true,
    ...over,
  });
  const mill = {
    name: 'Old Mill Park',
    kind: 'signature' as const,
    fact: 'Built in 1839.',
    place_id: 'g-mill',
  };

  it('offers a highlight with its usable photos and its checked fact, one photo or more (phase1300)', () => {
    const own = [photo('a', { score: 0.9 }), photo('b', { score: 0.85 })];
    const [place] = scriptPlaces(
      [...own, photo('c', { score: 1, usable: false })],
      [{ ...mill, verified: true }],
      'Roswell',
    );
    expect(place).toMatchObject({
      key: 'P1',
      chapter: 'signature',
      fact: 'Built in 1839.',
    });
    expect(place?.photos.map((p) => p.id)).toEqual(['a', 'b']);
    expect(scriptPlaces([photo('a')], [mill], 'Lithonia').map((p) => p.name)).toEqual([
      'Old Mill Park',
    ]);
  });
  it("offers a place's weak photos only when it has no good one, and then its best (phase1300)", () => {
    const quilt = photo('quilt', { score: 0.5 });
    const offered = (pool: PoolPhoto[]) =>
      scriptPlaces(pool, [mill], 'Dawsonville')[0]?.photos.map((p) => p.id);
    expect(offered([quilt, photo('planes', { score: 0.85 })])).toEqual(['planes']);
    expect(offered([quilt, photo('blur', { score: 0.3 })])).toEqual(['quilt']);
  });
  it('never lists a place without a photograph (phase1485)', () => {
    // Hampton High School: its best by score was second in its scene, so none was offered.
    const pool = [
      photo('first', { score: 0.6, scene: 'first', sceneRank: 1 }),
      photo('best', { score: 0.7, scene: 'first', sceneRank: 2 }),
    ];
    const places = scriptPlaces(pool, [mill], 'Hampton');
    expect(places.map((p) => p.photos.map((ph) => ph.id))).toEqual([['best']]);
  });
  it("offers a neighbourhood's photo of the town as a view of the city (phase1300)", () => {
    const town = photo('town', {
      poiId: 'poi-h',
      placeId: 'percho:community:x:listing-galleries',
      place: 'Maple Street',
      placeType: 'community_amenity',
      description: 'Aerial view of a town village area featuring a water tower',
    });
    const view = photo('v', {
      poiId: 'poi-v',
      place: 'Dawsonville',
      placeType: 'city_view',
      description: 'Aerial view of the race track',
    });
    const places = scriptPlaces([town, view], [], 'Dawsonville');
    expect(places.map((p) => [p.name, p.photos.length])).toEqual([['Dawsonville', 2]]);
  });
  it("leaves out a school's photo that shows a school of another level (phase1300)", () => {
    const school = {
      place: 'Dawson County Junior High School',
      bucket: 'schools',
      poiId: 'poi-s',
      placeId: 'g-s',
      score: 0.9,
    };
    const pool = [
      photo('own', { ...school, description: 'Exterior of Dawson County Junior High School' }),
      photo('field', { ...school, description: 'A school sports field and bleachers' }),
      photo('other', { ...school, description: 'Front entrance of Dawson County Middle School' }),
    ];
    const junior = { ...mill, kind: 'schools' as const, place_id: 'g-s' };
    expect(scriptPlaces(pool, [junior], 'Dawsonville')[0]?.photos.map((p) => p.id)).toEqual([
      'own',
      'field',
    ]);
  });
  it('withholds a fact that did not stand on its page', () => {
    const photos = [photo('a'), photo('b'), photo('c')];
    expect(scriptPlaces(photos, [mill], 'Roswell')[0]?.fact).toBeNull();
  });
  it('leaves out a place this research did not name', () => {
    const cafe = ['a', 'b', 'c'].map((id) =>
      photo(id, {
        poiId: 'poi-cafe',
        placeId: 'g-cafe',
        place: 'Table & Main',
        placeType: 'restaurant',
      }),
    );
    expect(scriptPlaces(cafe, [mill], 'Roswell')).toEqual([]);
  });
  it("offers the city's general views and a filmed community's footage as they are", () => {
    const views = photo('v', {
      poiId: 'poi-v',
      placeId: 'percho:city:c:views',
      place: 'Roswell',
      placeType: 'city_view',
      description: 'Aerial view of downtown Roswell',
    });
    // A quiet street of the city says nothing a line names (phase901).
    const street = photo('s', {
      poiId: 'poi-v',
      placeId: 'percho:city:c:views',
      place: 'Roswell',
      placeType: 'city_view',
      description: 'A quiet residential street with mature trees',
    });
    const homes = photo('h', {
      poiId: 'poi-h',
      placeId: 'percho:community:x:listing-galleries',
      place: 'Harlow Community',
      placeType: 'community_amenity',
    });
    const places = scriptPlaces([views, street, homes], [], 'Roswell');
    expect(places.find((p) => p.name === 'Roswell')).toMatchObject({
      general: true,
      chapter: null,
    });
    expect(places.find((p) => p.name === 'Roswell')?.photos.map((p) => p.id)).toEqual(['v']);
    expect(places.find((p) => p.name === 'Harlow Community')).toMatchObject({
      general: false,
      chapter: 'homes',
    });
  });
});

describe('shapeProblems', () => {
  const place = (key: string, ids: string[], general = false): ScriptPlace => ({
    key,
    poiId: `poi-${key}`,
    name: `Place ${key}`,
    chapter: null,
    fact: null,
    general,
    made: general,
    photos: ids.map((id) => ({ id }) as PoolPhoto),
  });
  const places = [
    place('P1', ['aaaaaaaa', 'aaaaaaab', 'aaaaaaac', 'aaaaaaad']),
    place('P2', ['bbbbbbbb', 'bbbbbbbc']),
    place('P3', ['cccccccc', 'cccccccd']),
    place('P4', ['dddddddd', 'ddddddde', 'dddddddf'], true),
  ];
  const short = (id: string) => id;
  const line = (...photos: string[]) => ({ say: 'x', shots: photos.map((photo) => ({ photo })) });

  it('passes lines of one to three photos, a place told once', () => {
    expect(
      shapeProblems(
        [line('aaaaaaaa', 'aaaaaaab', 'aaaaaaac'), line('bbbbbbbb'), line('cccccccc')],
        places,
        short,
      ),
    ).toEqual([]);
  });
  it('refuses a place under two lines, a photo used twice, and a photo not offered', () => {
    const problems = shapeProblems(
      [line('aaaaaaaa', 'aaaaaaab'), line('aaaaaaac', 'aaaaaaab'), line('bbbbbbbb', 'zzzzzzzz')],
      places,
      short,
    );
    expect(problems).toEqual([
      'line 2: photo aaaaaaab is used twice',
      'Place P1 (P1) is under line 1 and line 2 — a place is told once; put line 2 over another place',
      'line 3: photo zzzzzzzz is not in PLACES',
    ]);
  });
  it("lets the city's general views sit under any number of lines", () => {
    expect(
      shapeProblems([line('dddddddd', 'bbbbbbbb'), line('ddddddde', 'cccccccc')], places, short),
    ).toEqual([]);
  });
  it('refuses a callout that is not a figure', () => {
    const captioned = {
      say: 'x',
      shots: [
        { photo: 'aaaaaaaa', callout: { type: 'stat', big: 'Bike trails', label: 'x' } },
        { photo: 'aaaaaaab', callout: { type: 'stat', big: '6.8 mi', label: 'of trails' } },
      ],
    };
    expect(shapeProblems([captioned], places, short)).toEqual([
      'line 1: the callout "Bike trails" is not a figure — a callout prints a number from the facts, or the shot has none',
    ]);
  });
  it('refuses a line spread over three places', () => {
    expect(shapeProblems([line('aaaaaaaa', 'bbbbbbbb', 'cccccccc')], places, short)).toEqual([
      'line 1 is spoken over 3 places — a line is about one place, two at most',
    ]);
  });
});

describe('paceProblems', () => {
  const shot = (duration_s: number, engine = 'kenburns') => ({ duration_s, engine }) as never;
  const line = (index: number, startClip: number, endClip: number) =>
    ({ index, startClip, endClip }) as never;
  it('passes a film of three-to-five-second photos', () => {
    expect(
      paceProblems({
        shots: [shot(4), shot(4.5), shot(4)],
        segments: [line(0, 0, 2)],
        seconds: 100,
      }),
    ).toEqual([]);
  });
  it('names the line that holds a photo too long, a Seedance clip aside', () => {
    const problems = paceProblems({
      shots: [shot(4, 'seedance'), shot(7.5), shot(4), shot(4)],
      segments: [line(0, 0, 1), line(1, 2, 3)],
      seconds: 100,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('line 1 holds a photo for 7.5 s over 2 photo(s)');
  });
  it('refuses a film that would end past two minutes', () => {
    expect(paceProblems({ shots: [], segments: [], seconds: 119 })[0]).toContain('runs 119 s');
  });
});

describe('unnamedPlaces', () => {
  const place = (name: string, id: string, over: Partial<ScriptPlace> = {}): ScriptPlace => ({
    key: 'P',
    poiId: `poi-${id}`,
    name,
    chapter: 'history',
    fact: null,
    general: false,
    made: false,
    photos: [{ id } as PoolPhoto],
    ...over,
  });
  const places = [
    place('Bulloch Hall', 'aaaaaaaa'),
    place('Town Square', 'bbbbbbbb', { chapter: 'downtown' }),
    place('Heritage at Roswell Community', 'cccccccc', { chapter: 'homes', made: true }),
  ];
  const short = (id: string) => id;
  const line = (say: string, photo: string) => ({ say, shots: [{ photo }] });

  it('wants the city in the first line and a highlight named in its line', () => {
    expect(
      unnamedPlaces(
        [
          line('Martha Bulloch grew up in this Greek Revival mansion.', 'aaaaaaaa'),
          line('She married here in 1853.', 'aaaaaaaa'),
        ],
        places,
        short,
        'Roswell',
      ),
    ).toEqual([
      'line 1 opens the film without saying "Roswell" — name the city',
      'line 2 is spoken over Bulloch Hall without naming it — say its name, so the line stands on its own',
    ]);
  });
  it("passes a named place, a name of common words, and the pipeline's own places", () => {
    expect(
      unnamedPlaces(
        [
          line("Roswell grew up around Bulloch Hall's builders.", 'aaaaaaaa'),
          line('The lawn at the centre of town hosts concerts.', 'bbbbbbbb'),
          line('Homes here sell for about five hundred seventy thousand dollars.', 'cccccccc'),
        ],
        places,
        short,
        'Roswell',
      ),
    ).toEqual([]);
  });
});

describe('offeredPhotos', () => {
  const photo = (id: string, score: number, scene: string, sceneRank: number) =>
    ({ id, score, scene, sceneRank }) as PoolPhoto;
  it('offers one photo of a scene — its best', () => {
    const got = offeredPhotos(
      [
        photo('a1', 0.9, 'a', 1),
        photo('a2', 0.85, 'a', 2),
        photo('a3', 0.8, 'a', 3),
        photo('b1', 0.5, 'b', 1),
        photo('c1', 0.4, 'c', 1),
      ],
      4,
    );
    expect(got.map((p) => p.id)).toEqual(['a1', 'b1', 'c1']);
  });
  it('offers the next best of a scene whose best was left out before (phase1485)', () => {
    const got = offeredPhotos([photo('a2', 0.7, 'a', 2), photo('a3', 0.65, 'a', 3)], 4);
    expect(got.map((p) => p.id)).toEqual(['a2']);
  });
});

describe('twoAPlace (phase948)', () => {
  it('keeps two shots of one place a line, moving a dropped card to a kept shot', () => {
    const place: Record<string, string> = { a1: 'A', a2: 'A', a3: 'A', b1: 'B' };
    const out = twoAPlace(
      [
        {
          say: 'x',
          shots: [
            { photo: 'a1', callout: { type: 'stat', big: '#1', label: 'x' } },
            { photo: 'a2' },
            { photo: 'a3', callout: { type: 'stat', big: '+7%', label: 'y' } },
            { photo: 'b1' },
          ],
        },
      ],
      (p) => place[p],
    );
    expect(out[0]?.shots?.map((s) => [s.photo, s.callout?.big ?? null])).toEqual([
      ['a1', '#1'],
      ['a2', '+7%'],
      ['b1', null],
    ]);
  });
});

describe('phase1301 — sixteen thin films told again', () => {
  const five = (rest: string) => `Overview → ${rest}`;
  it('avoids every order in use, and once all are, those used more than the rarest', () => {
    expect(ordersToAvoid([five('A'), five('B'), five('A')])).toEqual([five('A'), five('B')]);
    const all = Array.from({ length: 24 }, (_, i) => five(String(i)));
    expect(ordersToAvoid([...all, five('3'), five('7')])).toEqual([five('3'), five('7')]);
    expect(ordersToAvoid(all)).toEqual([]);
  });
  it('gives a line with no photo one that stands for the town, its card kept', () => {
    const card = { big: '30 min' };
    const none = null as unknown as string;
    const lines = [
      { say: 'a', shots: [{ photo: 'p1' }, { photo: none }] },
      { say: 'b', shots: [{ photo: none }, { photo: none, callout: card }] },
      { say: 'c', shots: [] },
    ];
    expect(withPictures(lines, new Set(['p1', 's1']), ['p1', 's1'])).toEqual([
      { say: 'a', shots: [{ photo: 'p1' }] },
      { say: 'b', shots: [{ photo: 's1', callout: card }] },
    ]);
  });
  it('plays a photo two lines name under the first of them', () => {
    const lines = [
      { say: 'a', shots: [{ photo: 'p1' }] },
      { say: 'b', shots: [{ photo: 'p1' }, { photo: 'p2' }] },
    ];
    expect(
      withPictures(lines, new Set(['p1', 'p2']), []).map((l) => l.shots?.map((s) => s.photo)),
    ).toEqual([['p1'], ['p2']]);
  });
  it('opens on no neighbourhood, school or hospital', () => {
    const at = (name: string, chapter: string | null, description = 'a view') =>
      opensAFilm({ name, chapter, photos: [{ description } as PoolPhoto] });
    expect(at('Ashton Pointe', 'homes')).toBe(false);
    expect(at('Piedmont Eastside Medical Center', 'daily')).toBe(false);
    expect(at('Ashton Pointe', null, 'Aerial view of an apartment complex')).toBe(false);
    expect(at('Towne Green', 'events')).toBe(true);
  });
});

describe('threeAPlace (phase1300)', () => {
  it('shows three of a place in the whole film, and leaves no line without a picture', () => {
    const lines = [
      { say: 'x', shots: [{ photo: 'a1' }, { photo: 'a2' }] },
      {
        say: 'y',
        shots: [{ photo: 'a3' }, { photo: 'a4', callout: { big: '3' } }, { photo: 'v1' }],
      },
      { say: 'z', shots: [{ photo: 'a5' }] },
    ];
    const out = threeAPlace(lines, (p) => (p.startsWith('a') ? 'A' : undefined));
    expect(out.map((l) => l.shots?.map((s) => s.photo))).toEqual([
      ['a1', 'a2'],
      ['a3', 'v1'],
      ['a5'],
    ]);
    expect(out[1]?.shots?.[0]?.callout).toEqual({ big: '3' });
  });
});

describe('fillStills (phase1300)', () => {
  const place = (name: string, photos: Array<[string, number]>, general = false): ScriptPlace => ({
    key: name,
    poiId: name,
    name,
    chapter: null,
    fact: null,
    general,
    made: general,
    photos: photos.map(([id, score]) => ({ id, score, poiId: name }) as PoolPhoto),
  });
  const park = place('park', [
    ['gate', 0.95],
    ['festival', 0.9],
    ['pavilion', 0.95],
    ['court', 0.9],
    ['pines', 0.6],
  ]);
  const short = (id: string) => id;
  const long = Array(21).fill('word').join(' ');
  const film = (say: string, ...photos: string[]) => [
    { say, shots: photos.map((photo) => ({ photo })) },
  ];
  const shown = (lines: ReturnType<typeof fillStills>) => lines[0]?.shots?.map((s) => s.photo);

  it('gives a line that holds a still long more good photos of its place, three at most', () => {
    expect(shown(fillStills(film(long, 'gate'), [park], short))).toEqual([
      'gate',
      'festival',
      'pavilion',
    ]);
  });
  it('brings a section to its share with houses, never with the centre of town (phase1450)', () => {
    const at = (name: string, chapter: string, ...photos: string[]): ScriptPlace => ({
      ...place(name, []),
      chapter: chapter as ScriptPlace['chapter'],
      photos: photos.map(
        (id) =>
          ({ id, score: 0.9, poiId: name, description: `Aerial view of ${chapter}` }) as PoolPhoto,
      ),
    });
    const square = at('square', 'downtown', 'courthouse', 'depot');
    const lines = [{ say: long, chapter: 'homes', shots: [{ photo: 'elm1' }] }];
    const homes = new Set(['homes']);
    const elm = at('elm', 'homes', 'elm1');
    expect(shown(fillStills(lines, [elm, square], short, [], homes))).toEqual(['elm1']);
    const oak = at('oak', 'homes', 'oak1');
    const houses = (p: ScriptPlace) => ({
      ...p,
      photos: p.photos.map((ph) => ({ ...ph, description: 'Aerial view of houses' })),
    });
    expect(shown(fillStills(lines, [elm, houses(oak), square], short, [], homes))).toEqual([
      'elm1',
      'oak1',
    ]);
  });
  it('leaves a short line, a place with no good photo left and a view of the city as they are', () => {
    expect(shown(fillStills(film('A short line.', 'gate'), [park], short))).toEqual(['gate']);
    const weak = place('hall', [
      ['front', 0.9],
      ['door', 0.6],
    ]);
    expect(shown(fillStills(film(long, 'front'), [weak], short))).toEqual(['front']);
    const views = place(
      'city',
      [
        ['v1', 1],
        ['v2', 1],
      ],
      true,
    );
    expect(shown(fillStills(film(long, 'v1'), [views], short))).toEqual(['v1']);
  });
  it("gives a Commute line another neighbourhood's view from the air", () => {
    const view = (id: string, poiId: string, description: string) =>
      ({
        id,
        poiId,
        description,
        score: 0.9,
        usable: true,
        placeType: 'community_amenity',
      }) as PoolPhoto;
    const views = commuteViews([
      view('pool', 'rainhill', 'Aerial view of a neighborhood with a clubhouse and pool'),
      view('creek', 'creek', 'Aerial view of a residential neighborhood'),
      view('creek2', 'creek', 'Aerial view of a residential neighborhood in rolling hills'),
      view('ridge', 'ridge', 'Aerial view of houses and winding streets'),
    ]);
    expect(views.map((p) => p.id)).toEqual(['creek', 'creek2', 'ridge']);
    const lines = [{ ...film(long, 'creek')[0], chapter: 'commute' }];
    expect(shown(fillStills(lines, [], short, views))).toEqual(['creek', 'ridge']);
  });
  it('plays no attraction under the Commute while there is a view of the roads (phase1300)', () => {
    const track = { ...place('Motorsports Park', [['track', 1]]), chapter: 'signature' };
    const air = {
      id: 'air',
      poiId: 'creek',
      description: 'Aerial view of a neighborhood',
      score: 0.9,
    } as PoolPhoto;
    const card = { type: 'stat', big: '31 min', label: 'to work' };
    const lines = [{ say: 'x', chapter: 'commute', shots: [{ photo: 'track', callout: card }] }];
    expect(commutePictures(lines, [track], short, [air])[0]?.shots).toEqual([
      { photo: 'air', callout: card },
    ]);
    expect(commutePictures(lines, [track], short, [])).toEqual(lines);
  });
  it("leaves out a city site's photo that is not said to show its place", () => {
    const court = place('The Old Court House', [
      ['front', 0.95],
      ['sunset', 0.95],
    ]);
    Object.assign(court.photos[1] as PoolPhoto, {
      source: 'city_site',
      place: 'The Old Court House',
      description: 'A scenic sunset overlook from a mountain vantage point',
    });
    expect(shown(fillStills(film(long, 'front'), [court], short))).toEqual(['front']);
  });
  it("moves a card off the city's closing view", () => {
    const card = { type: 'stat', big: '2 miles', label: 'road circuit' };
    const lines = [{ say: 'x', shots: [{ photo: 'track' }, { photo: 'town', callout: card }] }];
    expect(cardOffClosing(lines, 'town')[0]?.shots).toEqual([
      { photo: 'track', callout: card },
      { photo: 'town', callout: undefined },
    ]);
    expect(cardOffClosing(lines, 'other')).toEqual(lines);
  });
  it('plays no photo another line shows, nor a fourth of its place', () => {
    const lines = [...film(long, 'gate'), ...film('Short.', 'festival')];
    expect(shown(fillStills(lines, [park], short))).toEqual(['gate', 'pavilion']);
  });
});

describe('a directed script', () => {
  const place = (key: string, ids: string[]): ScriptPlace => ({
    key,
    poiId: `poi-${key}`,
    name: `Place ${key}`,
    chapter: null,
    fact: null,
    general: false,
    made: false,
    photos: ids.map((id) => ({ id }) as PoolPhoto),
  });
  const places = [place('A', ['a1', 'a2']), place('B', ['b1', 'b2']), place('C', ['c1', 'c2'])];
  const line = (...photos: string[]) => ({ say: 'x', shots: photos.map((photo) => ({ photo })) });
  it('lets a line hold the three places its beat names, and a place return where the direction says', () => {
    const lines = [line('a1', 'b1', 'c1'), line('a2', 'b2')];
    expect(shapeProblems(lines, places, (id) => id)).toHaveLength(3);
    expect(shapeProblems(lines, places, (id) => id, { mayRepeat: () => true })).toEqual([]);
    expect(shapeProblems(lines, places, (id) => id, { mayRepeat: () => false })).toHaveLength(2);
  });
});

describe('fitCallout', () => {
  it('cuts a long source at a word and leaves the figure alone', () => {
    expect(
      fitCallout({
        big: '$128,654',
        source: 'U.S. Census Bureau, American Community Survey 5-year estimates 2020–2024',
      }),
    ).toEqual({ big: '$128,654', source: 'U.S. Census Bureau, American Community Survey' });
    expect(fitCallout({ big: '#6', source: 'Niche, 2025' })).toEqual({
      big: '#6',
      source: 'Niche, 2025',
    });
  });
});

describe('directedBeats', () => {
  const direction = [{}, {}, {}];
  it('passes every beat in order, a long one in two lines', () => {
    expect(directedBeats([{ beat: 1 }, { beat: 2 }, { beat: 2 }, { beat: 3 }], direction)).toEqual(
      [],
    );
  });
  it('names a missing beat, a beat out of order, and a line with none', () => {
    expect(directedBeats([{ beat: 2 }, { beat: 1 }, {}], direction)).toEqual([
      'line 2 goes back to beat 1 — the beats are told in order',
      'line 3 has no "beat" from 1 to 3',
      'beat 3 has no line — every beat is told',
    ]);
  });
});

describe('placeProblems', () => {
  const place = (
    name: string,
    ids: string[],
    bucket = 'schools',
    general = false,
  ): ScriptPlace => ({
    key: 'P',
    poiId: `poi-${name}`,
    name,
    chapter: null,
    fact: null,
    general,
    made: false,
    bucket,
    photos: ids.map((id) => ({ id }) as PoolPhoto),
  });
  const places = [
    place('Crabapple Middle School', ['crab0001']),
    place('Roswell High School', ['rhs00001']),
    place('Roswell', ['view0001'], 'other', true),
  ];
  const shot = (photo: string, label?: string) => ({
    photo,
    ...(label ? { callout: { type: 'stat', big: 'Top 2%', label } } : {}),
  });
  const short = (id: string) => id;
  it("refuses a callout on another place's photo, and one naming a place with no photo", () => {
    expect(
      placeProblems(
        [
          {
            chapter: 'schools',
            shots: [
              shot('crab0001', 'Mountain Park Elementary School'),
              shot('rhs00001', 'Crabapple Middle School'),
            ],
          },
        ],
        places,
        short,
        ['Mountain Park Elementary School'],
        'Roswell',
      ),
    ).toEqual([
      "line 1's callout names Mountain Park Elementary School, which has no photo — say its figure, but put no callout of it on screen",
      "line 1's callout about Crabapple Middle School sits on a photo of Roswell High School — put it on a photo of Crabapple Middle School",
    ]);
  });
  it('refuses a city view under a Schools line, and passes a callout on its own place', () => {
    expect(
      placeProblems(
        [
          {
            chapter: 'schools',
            shots: [shot('view0001'), shot('crab0001', 'Crabapple Middle School')],
          },
        ],
        places,
        short,
        [],
        'Roswell',
      ),
    ).toEqual([
      "line 1 is about schools but photo view0001 is Roswell — a Schools line plays schools' photos only",
    ]);
  });
});

describe('the rules of phase863', () => {
  const place = (name: string, id: string, over: Partial<ScriptPlace>): ScriptPlace => ({
    key: 'P',
    poiId: `poi-${name}`,
    name,
    chapter: null,
    fact: null,
    general: false,
    made: false,
    photos: [{ id } as PoolPhoto],
    ...over,
  });
  it('plays a Homes line over neighbourhoods only', () => {
    const places = [
      place('Heritage at Roswell', 'home0001', { chapter: 'homes', made: true }),
      place('Roswell', 'view0001', { general: true }),
    ];
    expect(
      placeProblems(
        [{ chapter: 'homes', shots: [{ photo: 'home0001' }, { photo: 'view0001' }] }],
        places,
        (id) => id,
        [],
        'Roswell',
      ),
    ).toEqual([
      "line 1 is about homes but photo view0001 is Roswell — a Homes line plays neighbourhoods' photos only",
    ]);
  });
});

describe('the opening shot (phase867)', () => {
  const photo = (id: string, description: string, width = 4000, height = 3000) =>
    ({ id, description, width, height }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: 'overview',
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);
  const hall = place('Milton City Hall', [
    photo('aerial01', 'Aerial view of the Milton City Hall complex'),
    photo('front001', 'Exterior facade of Milton City Hall'),
    photo('trail001', 'A wooden boardwalk trail winding through a forest', 1920, 1440),
  ]);
  const park = place('Birmingham Park', [photo('park0001', 'Drone view over Birmingham Park')]);
  const line = (say: string, first: { photo: string; seedance?: boolean }) => [
    { say, shots: [first, { photo: 'front001' }] },
  ];

  it('reads a wide view from its description', () => {
    expect(isWideView('Aerial view of the campus')).toBe(true);
    expect(isWideView("A bird's-eye view of the square")).toBe(true);
    expect(isWideView('Exterior facade of the library')).toBe(false);
  });

  it('opens on a wide, sharp photo of the place line 1 names', () => {
    const say = 'Milton, Georgia, is governed from its City Hall.';
    expect(
      openingProblems(line(say, { photo: 'aerial01' }), [hall, park], short, 'Milton'),
    ).toEqual([]);
  });

  it('refuses Seedance, a close view and a small photo on the opening', () => {
    const say = 'Milton, Georgia, is governed from its City Hall.';
    const moved = openingProblems(
      line(say, { photo: 'aerial01', seedance: true }),
      [hall],
      short,
      'Milton',
    );
    expect(moved.join()).toMatch(/seedance/);
    const close = openingProblems(line(say, { photo: 'front001' }), [hall], short, 'Milton');
    expect(close.join()).toMatch(/not a wide, sharp view — open on one of aerial01/);
    const small = openingProblems(line(say, { photo: 'trail001' }), [hall], short, 'Milton');
    expect(small.join()).toMatch(/not a wide, sharp view/);
  });

  it('opens on the place line 1 is about', () => {
    const problems = openingProblems(
      line('Milton, Georgia, is governed from its City Hall.', { photo: 'park0001' }),
      [hall, park],
      short,
      'Milton',
    );
    expect(problems.join()).toMatch(/opens on Birmingham Park, which line 1 does not name/);
  });

  it('holds only the place when no photo is wide and sharp', () => {
    const plain = place('Milton City Hall', [
      photo('front001', 'Exterior facade of Milton City Hall'),
    ]);
    expect(
      openingProblems(
        line('Milton is governed from its City Hall.', { photo: 'front001' }),
        [plain],
        short,
        'Milton',
      ),
    ).toEqual([]);
  });
});

describe('the closing shot and the unseen place (phase868)', () => {
  const photo = (id: string, description: string, width = 4000, height = 3000) =>
    ({ id, description, width, height }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: null,
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);
  const views = place('Milton', [photo('aerial02', 'Aerial view over Milton', 1920, 1440)], {
    general: true,
  });
  const park = place('Birmingham Park', [
    photo('trail002', 'A dirt hiking trail through a forest'),
    photo('trail003', 'A creek in the woods'),
  ]);
  const lines = (last: string) => [
    { say: 'Milton opens here.', shots: [{ photo: 'aerial01' }, { photo: 'x' }] },
    { say: 'Birmingham Park ends it.', shots: [{ photo: 'trail003' }, { photo: last }] },
  ];

  it('ends on a wide view of the city when there is one', () => {
    expect(closingProblems(lines('trail002'), [views, park], short).join()).toMatch(
      /ends on trail002, not a wide view — end the last line on one of aerial02/,
    );
    expect(closingProblems(lines('aerial02'), [views, park], short)).toEqual([]);
  });

  it('holds nothing when no wide view is left, and refuses a blank one', () => {
    expect(closingProblems(lines('trail002'), [park], short)).toEqual([]);
    expect(closingProblems(lines('trail002'), [views, park], short, new Set(['aerial02']))).toEqual(
      [],
    );
    expect(openingPhotos([views], new Set(['aerial02']), 720)).toEqual([]);
  });

  it('names no place the film has no photo of', () => {
    const problems = placeProblems(
      [{ say: 'From landmarks like the Thomas Byrd Senior House, Atlanta is near.', shots: [] }],
      [park],
      short,
      ['Thomas Byrd Sr. House', 'Hopewell Middle School'],
      'Milton',
    );
    expect(problems).toEqual([
      'line 1 names Thomas Byrd Sr. House, which the film has no photo of — leave it out and tell what the photos show',
    ]);
    // A shown place whose name holds the unseen one's is that place.
    const green = { ...park, name: 'The Green at Crabapple Market', poiId: 'poi-green' };
    expect(
      placeProblems(
        [{ say: 'Neighbours meet on The Green at Crabapple Market.', shots: [] }],
        [green],
        short,
        ['Crabapple Market'],
        'Milton',
      ),
    ).toEqual([]);
    // The same words are the same place, whatever the school is called.
    const school = { ...park, name: 'Birmingham Falls Elementary', poiId: 'poi-bfe' };
    expect(
      placeProblems(
        [{ say: 'It starts at Birmingham Falls Elementary.', shots: [] }],
        [school],
        short,
        ['Birmingham Falls Elementary School'],
        'Milton',
      ),
    ).toEqual([]);
    // One distinctive word is a road as often as a place.
    expect(
      placeProblems(
        [{ say: 'Down Hopewell Road.', shots: [] }],
        [park],
        short,
        ['Hopewell Middle School'],
        'Milton',
      ),
    ).toEqual([]);
  });
});

describe("a city's general photos (phase872)", () => {
  const photo = (id: string, description: string) =>
    ({ id, description, width: 1920, height: 1440 }) as PoolPhoto;
  const views = {
    key: 'P1',
    poiId: 'poi-views',
    name: 'Roswell',
    chapter: null,
    fact: null,
    general: true,
    made: true,
    bucket: 'other',
    photos: [
      photo(
        'river001',
        'A view of the Chattahoochee River flowing through a wooded area in Roswell, Georgia.',
      ),
      photo('trail001', 'A paved walking trail in a wooded area with a zero-mile marker sign.'),
      photo('tower001', 'Exterior facade and clock tower entrance of the Roswell Town Center.'),
      photo('aerial01', 'Aerial view of downtown Roswell'),
      photo('street01', 'A street view of downtown Roswell with historic brick storefronts.'),
    ],
  } as ScriptPlace;
  const short = (id: string) => id;
  const opening =
    'Unlike most Atlanta suburbs, Roswell, Georgia, grew from a pre-Civil War mill on the Chattahoochee River.';
  const downtown =
    'Daily life centers on the Roswell Historic District. Its repurposed brick storefronts hold dozens of dining spots.';

  it("refuses one that shows nothing its line names — Roswell's opening and Historic District", () => {
    const problems = cityViewProblems(
      [
        { say: opening, shots: [{ photo: 'river001' }, { photo: 'trail001' }] },
        { say: downtown, shots: [{ photo: 'tower001' }, { photo: 'street01' }] },
      ],
      [views],
      short,
      'Roswell',
    );
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('trail001');
    expect(problems[1]).toContain('tower001');
  });

  it('takes a wide view anywhere, and does not count the state after the city', () => {
    expect(
      cityViewProblems(
        [{ say: downtown, shots: [{ photo: 'aerial01' }] }],
        [views],
        short,
        'Roswell',
      ),
    ).toEqual([]);
    // "Roswell, Georgia" in both is no match on its own.
    expect(
      cityViewProblems(
        [{ say: 'Roswell, Georgia, sits on a ridge.', shots: [{ photo: 'river001' }] }],
        [views],
        short,
        'Roswell',
      ),
    ).toHaveLength(1);
  });
});

describe('settleEnds (phase896)', () => {
  const photo = (id: string, description: string) =>
    ({ id, description, width: 4000, height: 3000 }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: 'overview',
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);
  const hall = place('City Hall', [
    photo('front001', 'Exterior facade of City Hall'),
    photo('aerial01', 'Aerial view of the City Hall complex'),
  ]);
  const park = place('River Park', [
    photo('path0001', 'A path through the woods'),
    photo('bench001', 'A bench by the river'),
    photo('drone001', 'Drone view over River Park and the river'),
  ]);

  it("moves a line's own wide view to open the film, and takes Seedance off it", () => {
    const [first] = settleEnds(
      [
        {
          say: 'City Hall.',
          shots: [{ photo: 'front001', seedance: true }, { photo: 'aerial01' }],
        },
        { say: 'River Park.', shots: [{ photo: 'path0001' }, { photo: 'drone001' }] },
      ],
      [hall, park],
      short,
    );
    expect(first?.shots?.map((s) => s.photo)).toEqual(['aerial01', 'front001']);
    expect(first?.shots?.[0]?.seedance).toBe(false);
  });

  it("ends on a wide view of the last line's place, swapping in one no line uses", () => {
    const settled = settleEnds(
      [
        { say: 'City Hall.', shots: [{ photo: 'aerial01' }, { photo: 'front001' }] },
        { say: 'River Park.', shots: [{ photo: 'path0001' }, { photo: 'bench001' }] },
      ],
      [hall, park],
      short,
    );
    expect(settled[1]?.shots?.map((s) => s.photo)).toEqual(['path0001', 'drone001']);
  });
});

describe("the writer's mechanical rules, in code (phase901)", () => {
  const photo = (id: string, description: string) =>
    ({ id, description, width: 4000, height: 3000 }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: null,
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);

  it("ends on the city's own wide view when the last place has none", () => {
    const views = place('Johns Creek', [photo('aerialjc', 'Aerial view of Johns Creek')], {
      general: true,
    });
    const hospital = place('Emory Johns Creek Hospital', [
      photo('hosp0001', 'The hospital entrance'),
      photo('hosp0002', 'The hospital tower'),
    ]);
    const settled = settleEnds(
      [
        { say: 'a', shots: [{ photo: 'hosp0002' }] },
        { say: 'b', shots: [{ photo: 'hosp0001' }] },
      ],
      [views, hospital],
      short,
    );
    expect(settled[1]?.shots?.map((s) => s.photo)).toEqual(['aerialjc']);
  });

  it('shows the writer only the schools the film can show', () => {
    const facts = {
      education: {
        schools: [
          { name: 'Shakerag Elementary School', detail: 'Top 1%' },
          { name: 'Autrey Mill Middle School', detail: 'Top 2%' },
        ],
      },
    };
    const shown = withShownSchools(
      facts,
      [
        place('Shakerag Elementary School', [photo('shak0001', 'The school')], {
          bucket: 'schools',
        }),
      ],
      'Johns Creek',
    );
    expect(shown.education.schools.map((s) => s.name)).toEqual(['Shakerag Elementary School']);
  });
});

describe('schools and the closing view, from the photos (phase903)', () => {
  const photo = (id: string, description: string) =>
    ({ id, description, width: 4000, height: 3000 }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: null,
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);

  it('names the schools the writer may use, and the levels it may not', () => {
    const rule = schoolsRule([
      place('Johns Creek High School', [photo('a', 'x')], { bucket: 'schools' }),
      place('Northview High School', [photo('b', 'x')], { bucket: 'schools' }),
      place('Cauley Creek Park', [photo('c', 'x')]),
    ]);
    expect(rule).toContain(
      'Johns Creek High School (high, 1 photo); Northview High School (high, 1 photo)',
    );
    // A school with one photo shares its line (phase1022).
    expect(rule).toContain('shares its line with another school');
    expect(rule).toContain('STILL has its 2 lines');
    expect(
      schoolsRule([
        place('Lambert High School', [photo('a', 'x'), photo('b', 'y')], { bucket: 'schools' }),
      ]),
    ).toContain('Lambert High School (high).');
    expect(rule).toContain('No elementary or middle school has photos');
    expect(schoolsRule([])).toContain('no school has photos');
  });

  it("keeps the city's second wide view for the last shot, and plays it last", () => {
    const views = place(
      'Johns Creek',
      [
        photo('aerial01', 'Aerial view of Johns Creek'),
        photo('aerial02', 'Drone view over the river'),
      ],
      { general: true },
    );
    const reserve = closingReserve([views]);
    expect(reserve?.id).toBe('aerial02');
    const lines = withClosing(
      [
        { say: 'a', shots: [{ photo: 'aerial01' }] },
        {
          say: 'b',
          chapter: 'commute',
          shots: [{ photo: 'x1' }, { photo: 'x2' }, { photo: 'x3' }],
        },
      ],
      reserve,
      short,
    );
    expect(lines[1]?.shots?.map((s) => s.photo)).toEqual(['x1', 'x2', 'aerial02']);
    expect(
      closingReserve([place('Johns Creek', [photo('aerial01', 'Aerial view')], { general: true })]),
    ).toBeNull();
  });

  it('counts any view of the city once it is given the name (phase1022)', () => {
    const square = place('City Square East', [
      photo('centre01', 'Aerial view of Hoschton city center featuring a water tower'),
      photo('homes001', 'Aerial view showing a row of townhomes'),
    ]);
    const hall = place('Hoschton City Hall', [
      photo('hall0001', 'Drone view over downtown Hoschton'),
    ]);
    const school = place(
      'West Jackson Middle',
      [photo('school01', 'Aerial view of Hoschton campus')],
      {
        bucket: 'schools',
      },
    );
    expect(closingReserve([square, hall, school])).toBeNull();
    expect(cityViews([square, hall, school], 'Hoschton').map((p) => p.id)).toEqual([
      'centre01',
      'hall0001',
    ]);
    expect(closingReserve([square, hall, school], new Set(), 'Hoschton')?.id).toBe('hall0001');
    // A subdivision "in Flowery Branch" is not a view of Flowery Branch (phase1022.1).
    const sterling = place('Sterling on the Lake', [
      photo(
        'sterl001',
        'Aerial view of the Sterling on the Lake residential community in Flowery Branch, GA, showing houses',
      ),
      photo('main0001', 'Aerial view of downtown Flowery Branch with brick storefronts'),
    ]);
    expect(cityViews([sterling], 'Flowery Branch').map((p) => p.id)).toEqual(['main0001']);
  });

  it("does not end a Schools or Homes line on the city's view", () => {
    const lines = withClosing(
      [
        { say: 'a', shots: [{ photo: 'a1' }] },
        { say: 'b', chapter: 'schools', shots: [{ photo: 's1' }, { photo: 's2' }] },
      ],
      photo('aerial02', 'Aerial view'),
      short,
    );
    expect(lines[1]?.shots?.map((s) => s.photo)).toEqual(['s1', 's2']);
  });
});

describe('orderBySaying (phase909)', () => {
  const photo = (id: string) => ({ id, description: 'x', width: 4000, height: 3000 }) as PoolPhoto;
  const place = (name: string, ids: string[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: null,
      fact: null,
      general: false,
      made: false,
      photos: ids.map(photo),
      ...over,
    }) as ScriptPlace;
  it('plays the place a line names first, first', () => {
    const places = [
      place('Emory Johns Creek Hospital', ['hosp0001']),
      place('Ocee Library', ['libr0001']),
      place('Johns Creek', ['view0001'], { general: true }),
    ];
    const [line] = orderBySaying(
      [
        {
          say: 'Ocee Library sits a mile from Emory Johns Creek Hospital.',
          shots: [{ photo: 'view0001' }, { photo: 'hosp0001' }, { photo: 'libr0001' }],
        },
      ],
      places,
      (id) => id.slice(0, 8),
      'Johns Creek',
    );
    expect(line?.shots?.map((s) => s.photo)).toEqual(['libr0001', 'hosp0001', 'view0001']);
  });
  it("knows a school whose name is the city's and nothing else (phase1492)", () => {
    const [line] = orderBySaying(
      [
        {
          say: 'Bethlehem Elementary School feeds into Haymon-Morris Middle School, ranked around a hundred eighty-fifth in Georgia.',
          shots: [{ photo: 'haym0001' }, { photo: 'beth0001' }],
        },
      ],
      [
        place('Haymon-Morris Middle School', ['haym0001']),
        place('Bethlehem Elementary School', ['beth0001']),
      ],
      (id) => id.slice(0, 8),
      'Bethlehem',
    );
    expect(line?.shots?.map((s) => s.photo)).toEqual(['beth0001', 'haym0001']);
  });
});

describe('timeCallouts (phase917)', () => {
  const timed = (lines: Parameters<typeof timeCallouts>[0]) =>
    timeCallouts(lines, () => null, 'Johns Creek');
  const card = (said: string) => ({
    type: 'stat',
    big: '82,453',
    label: 'Population',
    source: 'Census',
    said,
  });
  it('puts a card on the shot on screen as its words are said, and drops one never said', () => {
    const [line] = timed([
      {
        say: 'Incorporated in 2006 near Shakerag Park, Johns Creek is a city of about eighty-two thousand people.',
        shots: [
          { photo: 'a', callout: card('about eighty-two thousand people') },
          { photo: 'b' },
          { photo: 'c' },
        ],
      },
    ]);
    expect(line?.shots?.map((s) => s.callout?.big ?? null)).toEqual([null, null, '82,453']);
    expect(line?.shots?.[2]?.callout).not.toHaveProperty('said');
    const [unsaid] = timed([
      {
        say: 'The Boardwalk opened in 2026.',
        shots: [{ photo: 'a', callout: card('twenty acres') }],
      },
    ]);
    expect(unsaid?.shots?.[0]?.callout).toBeUndefined();
  });

  // The four lines a school stood in under another school's figure (phase1492).
  const rank = (big: string, said: string) => ({
    type: 'stat',
    big,
    label: 'x',
    said,
  });
  it.each([
    [
      'Warner Robins',
      'Among Georgia public schools, Quail Run Elementary ranks around three hundredth and Feagin Mill Middle around ninetieth.',
      [
        ['Quail Run Elementary School', rank('#305', 'around three hundredth')],
        ['Feagin Mill Middle School', rank('#91', 'around ninetieth')],
      ],
      ['#305', '#91'],
    ],
    [
      'Milton',
      'Birmingham Falls Elementary ranks in Georgia’s top one percent for proficiency, and Northwestern Middle School in the top four percent.',
      [
        ['Birmingham Falls Elementary', rank('Top 1%', 'top one percent')],
        ['Northwestern Middle School', rank('Top 4%', 'top four percent')],
        ['Northwestern Middle School', undefined],
      ],
      ['Top 1%', null, 'Top 4%'],
    ],
    [
      'Tucker',
      'Smoke Rise Elementary teaches coding and has room for nine hundred students. Tucker Middle is nearly full.',
      [
        ['Smoke Rise Elementary School', rank('99%', 'nearly full')],
        ['Tucker Middle School', rank('900', 'nine hundred students')],
      ],
      ['900', '99%'],
    ],
    [
      'Bethlehem',
      'Bethlehem Elementary School feeds into Haymon-Morris Middle School, ranked around a hundred eighty-fifth in Georgia.',
      [
        ['Haymon-Morris Middle School', undefined],
        ['Bethlehem Elementary School', rank('#185', 'around a hundred eighty-fifth')],
      ],
      ['#185', null],
    ],
    [
      'Shoreline',
      'At Shorecrest, nearly sixty percent of seniors had taken an AP exam, versus about half at Shorewood.',
      [
        ['Shorecrest High School', rank('59%', 'nearly sixty percent')],
        ['Shorewood High School', rank('52%', 'about half')],
      ],
      ['59%', '52%'],
    ],
    // More said of one place than it has pictures: a card is left out, never lent to the other place.
    [
      'Milltown',
      'Mill High has two thousand students and a ninety percent graduation rate; Oak Middle opened in 2020.',
      [
        ['Mill High School', rank('2,000', 'two thousand students')],
        ['Oak Middle School', rank('90%', 'ninety percent')],
      ],
      ['2,000', null],
    ],
  ] as const)(
    'never puts a figure on the photograph of another place: %s',
    (city, say, shots, cards) => {
      const names = new Map(shots.map(([name], i) => [String(i), name as string]));
      const [line] = timeCallouts(
        [
          {
            say,
            shots: shots.map(([, callout], i) => ({
              photo: String(i),
              ...(callout ? { callout } : {}),
            })),
          },
        ],
        (photo) => names.get(photo),
        city,
      );
      expect(line?.shots?.map((s) => s.callout?.big ?? null)).toEqual(cards);
    },
  );
});

describe('addCallouts (phase936)', () => {
  const line = {
    say: 'West Roswell attends Roswell High School, a fifty-four-acre campus opened in 1939.',
    shots: [
      { photo: 'aaaaaaaa', callout: { type: 'stat', big: '#12', label: 'in Georgia' } },
      { photo: 'bbbbbbbb' },
      { photo: 'cccccccc' },
    ],
  };
  const card = (big: string, said: string, n = 1) => ({
    line: n,
    type: 'stat',
    big,
    label: 'x',
    said,
  });
  it('keeps the cards a line has and puts new ones on free shots as their words are said', () => {
    const [out] = addCallouts(
      [line],
      [card('54 acres', 'fifty-four-acre'), card('1939', '1939')],
      'Roswell',
    );
    expect(out?.shots.map((s) => s.callout?.big)).toEqual(['#12', '54 acres', '1939']);
    expect(out?.shots[1]?.callout).not.toHaveProperty('said');
  });
  it('skips a figure the line already shows, one it does not say, and other lines’ cards', () => {
    const [out] = addCallouts(
      [line],
      [
        card('#12', 'Roswell High'),
        card('2,000', 'two thousand'),
        card('54 acres', 'fifty-four-acre', 2),
      ],
      'Roswell',
    );
    expect(out?.shots.map((s) => s.callout?.big)).toEqual(['#12', undefined, undefined]);
  });
});

describe('paceCards (phase948)', () => {
  const shot = (big?: string) => ({
    photo: 'aaaaaaaa',
    ...(big ? { callout: { type: 'stat', big, label: 'x' } } : {}),
  });
  const bigs = (lines: ReturnType<typeof paceCards>) =>
    lines.map((l) => (l.shots ?? []).map((s) => s.callout?.big ?? null));
  it('drops years and repeats, keeps two cards a line when shots apart', () => {
    const out = paceCards([
      { say: 'a', shots: [shot('30,629'), shot(), shot('1839')] },
      { say: 'b', shots: [shot('$350,600'), shot(), shot('$1,613')] },
      { say: 'c', shots: [shot(), shot('$350,600'), shot()] },
    ]);
    expect(bigs(out)).toEqual([
      ['30,629', null, null],
      ['$350,600', null, '$1,613'],
      [null, null, null],
    ]);
  });
  it('keeps cards on shots in a row — a figure said is shown (phase971)', () => {
    const out = paceCards([
      { say: 'a', shots: [shot(), shot('160 acres')] },
      { say: 'b', shots: [shot('88.3%'), shot('32 min'), shot('#1')] },
    ]);
    expect(bigs(out)).toEqual([
      [null, '160 acres'],
      ['88.3%', '32 min', '#1'],
    ]);
  });
  it("drops a card whose figure another card's label prints (phase971)", () => {
    const out = paceCards([
      {
        say: 'a',
        shots: [
          shot('91 min'),
          {
            photo: 'bbbbbbbb',
            callout: { type: 'stat', big: '~58 min', label: 'to downtown Atlanta · 91 at rush' },
          },
        ],
      },
    ]);
    expect(bigs(out)).toEqual([[null, '~58 min']]);
  });
  it(`keeps at most ${MAX_FILM_CARDS}, dropping the weakest`, () => {
    const lines = Array.from({ length: 20 }, (_, i) => ({
      say: String(i),
      shots: [shot(i < 2 ? `${i + 10} min` : `#${i}`), shot()],
    }));
    const out = paceCards(lines)
      .flatMap((l) => l.shots ?? [])
      .filter((s) => s.callout);
    expect(out).toHaveLength(MAX_FILM_CARDS);
    expect(out.some((s) => String(s.callout?.big).endsWith('min'))).toBe(false);
  });
});

describe('a line the film cannot hold as written is noted, never refused (owner 2026-12-11)', () => {
  it('names lines over 26 words', () => {
    const say = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
    expect(longLines([{ say: say(26) }, { say: say(27) }])).toEqual([
      'line 2 is 27 words (the aim is 26)',
    ]);
  });

  it('stores a long line, drops an unknown chapter and a fifth shot', () => {
    const shots = ['aaaaaaaa', 'bbbbbbbb', 'cccccccc', 'dddddddd', 'eeeeeeee'].map((photo) => ({
      photo,
    }));
    const line = storedLine({ say: 'a b c', chapter: 'nightlife', shots }, new Map(), 'Canton');
    expect(line.chapter).toBeUndefined();
    expect(line.shots.map((s) => s.photo)).toEqual([
      'aaaaaaaa',
      'bbbbbbbb',
      'cccccccc',
      'dddddddd',
    ]);
    expect(storedLine({ say: 'a', chapter: 'homes', shots }, new Map(), 'Canton').chapter).toBe(
      'homes',
    );
  });

  it("keeps a place's name whole, however long (phase1581)", () => {
    const place = 'Emory University Orthopaedics & Spine Hospital Community';
    const line = storedLine(
      { say: 'a b c', chapter: 'services', shots: [{ photo: 'aaaaaaaa' }] },
      new Map([['aaaaaaaa', { place } as PoolPhoto]]),
      'Tucker',
    );
    expect(line.shots[0]?.label).toBe('Emory University Orthopaedics & Spine Hospital');
    const film = cityProfileSchema.shape.film.safeParse({ lines: [line, line, line, line] });
    expect(film.success).toBe(true);
  });
});

describe('phase1022 — rules from the Hoschton / Dacula reviews', () => {
  const photo = (id: string, description: string, over: Partial<PoolPhoto> = {}) =>
    ({ id, description, width: 1024, height: 768, score: 0.9, ...over }) as PoolPhoto;
  const place = (name: string, photos: PoolPhoto[], over: Partial<ScriptPlace> = {}) =>
    ({
      key: 'P',
      poiId: `poi-${name}`,
      name,
      chapter: 'overview',
      fact: null,
      general: false,
      made: false,
      photos,
      ...over,
    }) as ScriptPlace;
  const short = (id: string) => id.slice(0, 8);

  it('knows a photo of homes from a photo of the pool', () => {
    expect(
      showsHomes(
        'Aerial view of a neighborhood community featuring a large lake and surrounding residential homes',
      ),
    ).toBe(true);
    expect(showsHomes('Aerial view of the Cambridge at Towne Center residential community')).toBe(
      true,
    );
    expect(
      showsHomes(
        'Aerial view of the Twin Lakes community clubhouse, featuring swimming pools, surrounding parking',
      ),
    ).toBe(false);
    expect(showsHomes('Aerial view of a community pool and clubhouse at Creekside Village')).toBe(
      false,
    );
    expect(
      showsHomes(
        'A wooden open-air pavilion in a grassy field, with residential homes visible in the background.',
      ),
    ).toBe(false);
    expect(showsHomes('Aerial view of a wooded area at Deer Creek Farms')).toBe(false);
  });

  it('offers a Homes line the photos of homes when a neighbourhood has one', () => {
    const homes1 = photo('h1', 'Aerial view of a residential neighborhood with detached houses');
    const homes2 = photo('h2', 'A street of townhomes');
    const pool = photo('p1', 'A community swimming pool and cabana');
    expect(homesFirst([pool, homes1, homes2]).map((p) => p.id)).toEqual(['h1', 'h2']);
    expect(homesFirst([pool, homes1]).map((p) => p.id)).toEqual(['h1']);
    expect(homesFirst([pool]).map((p) => p.id)).toEqual(['p1']);
  });

  it("opens the film on the city's view, whichever place line 1 names", () => {
    const complex = place('Legacy Sports Complex', [
      photo('metal001', 'Aerial view of Legacy Sports Complex, a large industrial-style building', {
        width: 3312,
        height: 3972,
      }),
      photo('field001', 'A turf field'),
    ]);
    const square = place(
      'City Square East',
      [photo('centre01', 'Aerial view of Hoschton city center featuring a water tower')],
      { made: true, chapter: 'homes' },
    );
    const park = place('Hoschton Park', [photo('park0001', 'x'), photo('park0002', 'y')]);
    const lines = [
      {
        say: 'Hoschton and Legacy Sports Complex.',
        shots: [{ photo: 'metal001' }, { photo: 'field001' }],
      },
      { say: 'Hoschton Park.', shots: [{ photo: 'park0001' }, { photo: 'park0002' }] },
    ];
    // Without the city's name: the sharp wide view of line 1's place, as before.
    expect(settleEnds(lines, [complex, square, park], short)[0]?.shots?.[0]?.photo).toBe(
      'metal001',
    );
    const settled = settleEnds(lines, [complex, square, park], short, new Set(), 'Hoschton');
    expect(settled[0]?.shots?.map((s) => s.photo)).toEqual(['centre01', 'field001']);
  });

  it('gives up a line of a three-line section when the film runs long', () => {
    const line = (chapter: string, cards = 0) => ({
      say: 'x',
      chapter,
      shots: [{ photo: 'a', ...(cards ? { callout: { big: '#1' } } : {}) }],
    });
    // Overview has three: the history line (no card) goes, not the opening.
    expect(
      lineToDrop([
        line('overview', 1),
        line('history'),
        line('growth', 1),
        line('homes'),
        line('homes'),
        line('schools'),
        line('schools'),
      ]),
    ).toBe(1);
    // Life has three and ends the film: its middle line, never the last.
    expect(
      lineToDrop([
        line('overview'),
        line('homes'),
        line('homes'),
        line('outdoor'),
        line('daily'),
        line('events'),
      ]),
    ).toBe(4);
    expect(lineToDrop([line('overview'), line('homes'), line('homes')])).toBe(-1);
    // A market in two pictures outlasts a library's one, whatever their cards (phase1300).
    const market = { say: 'x', chapter: 'events', shots: [{ photo: 'a' }, { photo: 'b' }] };
    expect(lineToDrop([line('overview'), line('daily', 1), market, line('outdoor')])).toBe(1);
  });

  it('notes a commute told from a neighbourhood', () => {
    const farms = place('Deer Creek Farms', [photo('a', 'x')], { made: true, chapter: 'homes' });
    const notes = commuteFromANeighbourhood(
      [
        {
          say: 'From wooded lots in Deer Creek Farms, downtown Atlanta is an hour.',
          chapter: 'commute',
        },
        { say: 'From Hoschton, the airport is seventy minutes.', chapter: 'commute' },
        { say: 'Deer Creek Farms has multi-acre lots.', chapter: 'homes' },
      ],
      [farms],
      'Hoschton',
    );
    expect(notes).toEqual([
      "line 1 tells the commute from Deer Creek Farms — the drive is the city's",
    ]);
  });
});

describe('a line of the whole city takes its pictures from its section (phase1403)', () => {
  const photo = (id: string, poiId: string, description: string) =>
    ({ id, poiId, score: 0.9, description }) as PoolPhoto;
  const place = (name: string, chapter: string | null, photos: PoolPhoto[], general = false) =>
    ({
      key: name,
      poiId: name,
      name,
      chapter,
      fact: null,
      general,
      made: general,
      photos,
    }) as ScriptPlace;
  const creek = place('creek', 'homes', [
    photo('creek-1', 'creek', 'Aerial view of homes on a cul-de-sac'),
  ]);
  const glen = place('glen', 'homes', [
    photo('glen-1', 'glen', 'A row of brick houses with front porches'),
    photo('glen-pool', 'glen', 'The neighborhood pool and clubhouse beside houses'),
  ]);
  const square = place('square', 'downtown', [
    photo('square-lobby', 'square', 'The lobby inside the old hotel'),
    photo('square-1', 'square', 'Storefronts along the main street'),
  ]);
  const road = place('exit', 'commute', [
    photo('exit-1', 'exit', 'The interchange from the overpass'),
  ]);
  const short = (id: string) => id;
  const long = Array(21).fill('word').join(' ');
  const shown = (lines: ReturnType<typeof fillStills>) => lines[0]?.shots?.map((s) => s.photo);

  it("gives a Homes line another neighbourhood's houses, never its pool", () => {
    const film = [{ say: long, chapter: 'homes', shots: [{ photo: 'creek-1' }] }];
    expect(shown(fillStills(film, [creek, glen, square], short))).toEqual([
      'creek-1',
      'glen-1',
      'square-1',
    ]);
  });
  it('gives a Commute line a road, then the centre from outside', () => {
    const film = [{ say: long, chapter: 'commute', shots: [{ photo: 'creek-1' }] }];
    expect(shown(fillStills(film, [creek, square, road], short))).toEqual([
      'creek-1',
      'exit-1',
      'square-1',
    ]);
  });
  it('leaves a line of any other section to its own place', () => {
    const film = [{ say: long, chapter: 'schools', shots: [{ photo: 'creek-1' }] }];
    expect(shown(fillStills(film, [creek, glen, square, road], short))).toEqual(['creek-1']);
  });
});

describe('the opening chosen by the views (phase1403)', () => {
  const v = (over: Partial<PhotoView> = {}): PhotoView => ({
    vantage: 'street',
    light: 'day',
    shows: 'one_building',
    life: 'none',
    warped: false,
    opens: 'fair',
    ...over,
  });
  const photo = (id: string, view: PhotoView | undefined, score = 0.9, upright = false) =>
    ({
      id,
      poiId: id,
      score,
      description: id,
      width: upright ? 1000 : 2000,
      height: upright ? 2000 : 1000,
      ...(view ? { view } : {}),
    }) as PoolPhoto;
  const place = (name: string, chapter: string | null, photos: PoolPhoto[], more = {}) =>
    ({
      key: name,
      poiId: name,
      name,
      chapter,
      fact: null,
      general: false,
      made: false,
      photos,
      ...more,
    }) as ScriptPlace;
  const roof = photo('roof', v({ vantage: 'air', opens: 'weak' }), 0.95);
  const concert = photo(
    'concert',
    v({ vantage: 'air', shows: 'event_or_crowd', life: 'crowd', light: 'dusk', opens: 'strong' }),
  );
  const court = photo('court', v({ vantage: 'inside', shows: 'other', opens: 'weak' }), 1);
  const city = place('Milltown', null, [roof, concert, court], { general: true, made: true });

  it('opens on the concert, not the roof a word called aerial', () => {
    expect(openingByView([city])?.photo.id).toBe('concert');
    expect(openingByView([city])?.weak).toBe(false);
  });
  it('never opens on a neighbourhood, a school or an upright photograph', () => {
    const strong = v({ shows: 'town_centre', vantage: 'air', opens: 'strong' });
    const homes = place('Glen', 'homes', [photo('glen', strong)]);
    const school = place('Mill High', 'schools', [photo('school', strong)]);
    const tall = place('Tower', 'signature', [photo('tall', strong, 0.9, true)]);
    expect(openingByView([homes, school, tall])).toBeNull();
  });
  it('says a city has nothing to open on, and gives its least weak', () => {
    const lawn = photo('lawn', v({ shows: 'lawn_or_path', opens: 'weak' }));
    const hall = photo('hall', v({ opens: 'weak' }));
    const got = openingByView([
      place('Park', 'outdoor', [lawn]),
      place('Hall', 'downtown', [hall]),
    ]);
    expect(got?.photo.id).toBe('hall');
    expect(got?.weak).toBe(true);
  });
  it('leaves the old way to a city whose photographs were not read', () => {
    expect(openingByView([place('Park', 'outdoor', [photo('unread', undefined)])])).toBeNull();
  });

  it('makes that photograph the first shot, wherever the writer put it', () => {
    const short = (id: string) => id;
    const film = [
      { say: 'Milltown.', shots: [{ photo: 'roof' }, { photo: 'court' }] },
      { say: 'The lawn.', shots: [{ photo: 'concert' }] },
    ];
    const got = settleEnds(film, [city], short, new Set(), 'Milltown', concert);
    expect(got.map((l) => l.shots?.map((s) => s.photo))).toEqual([['concert', 'court'], ['roof']]);
    const held = [{ say: 'Milltown.', shots: [{ photo: 'roof' }, { photo: 'concert' }] }];
    expect(
      settleEnds(held, [city], short, new Set(), 'Milltown', concert)[0]?.shots?.map(
        (x) => x.photo,
      ),
    ).toEqual(['concert', 'roof']);
  });

  it('takes a view for wide by where it was taken from, once it is read', () => {
    expect(
      seenWide({
        description: 'An overhead view of people playing pickleball',
        view: v({ vantage: 'inside' }),
      }),
    ).toBe(false);
    expect(
      seenWide({ description: 'A street of shopfronts', view: v({ vantage: 'raised' }) }),
    ).toBe(true);
    expect(seenWide({ description: 'Aerial view of the square' })).toBe(true);
  });

  it('offers a place its outside, daylight photographs before a better-scored night', () => {
    const night = photo('night', v({ light: 'night' }), 0.95);
    const day = photo('day', v(), 0.9);
    const unread = photo('unread', undefined, 0.85);
    expect(offeredPhotos([night, day, unread], 2).map((p) => p.id)).toEqual(['day', 'unread']);
    expect(offeredPhotos([night], 2).map((p) => p.id)).toEqual(['night']);
  });

  it('tells the writer each view and the one opening', () => {
    const prompt = scriptPrompt({
      city: 'Milltown',
      state: 'GA',
      facts: {},
      angle: null,
      signature: null,
      places: [city],
      short: (id: string) => id,
      usedOrders: [],
      problems: [],
      last: null,
      opening: [],
      openingShot: { id: 'concert', description: 'A concert on the lawn', place: 'Milltown' },
    });
    expect(prompt).toContain('concert [0.90] from the air, dusk, an event, a crowd | concert');
    expect(prompt).toContain(
      'the film\'s first shot is concert: "A concert on the lawn" (Milltown). It is chosen',
    );
    expect(prompt).toContain("THE FIRST THREE LINES ARE THE FILM'S FACE");
  });
});

describe("a film told from the city's Facts (phase1403)", () => {
  const ask = {
    city: 'Milltown',
    state: 'GA',
    facts: {},
    angle: null,
    signature: null,
    places: [],
    short: (id: string) => id,
    usedOrders: [],
    problems: [],
    last: null,
    opening: [],
    telling: { differs: [], takeaways: [] },
  };
  const living = [
    {
      side: 'good' as const,
      line: 'No town property tax on your home',
      why: 'In 2025 Milltown charged $0 and Oldtown $272.10.',
      source: 'https://www.milltown.gov/tax',
    },
    {
      side: 'watch' as const,
      line: 'Trucks crowd the Highway 53 exit',
      why: 'The 2025 plan says so.',
      source: 'https://www.milltown.gov/plan',
    },
  ];

  it('gives the writer each fact by an id, its side and its page, and asks which a line tells', () => {
    const prompt = scriptPrompt({ ...ask, living });
    expect(prompt).toContain('[c1] + No town property tax on your home. In 2025');
    expect(prompt).toContain('[c2] − Trucks crowd the Highway 53 exit.');
    expect(prompt).toContain('(milltown.gov)');
    expect(prompt).toContain('"facts": ["c2"]');
    expect(prompt).toContain('AT LEAST HALF THE LINES');
    // The census pairs and a building's square feet are not asked of such a film.
    expect(prompt).not.toContain('the median rent and household income');
    expect(prompt).not.toContain('THE TELLING is set');
  });

  it('leaves the prompt asked today word for word where no facts are given', () => {
    const today = scriptPrompt(ask);
    expect(today).not.toContain('SIX MONTHS');
    expect(today).not.toContain('"facts"');
    expect(scriptPrompt({ ...ask, living: [] })).toBe(today);
  });

  it('keeps on a stored line the facts its writer named, and carries stored ones through', () => {
    const shots = [{ photo: 'aaaaaaaa' }];
    const told = storedLine(
      { say: 'No town tax.', facts: ['c1', 'c9'], shots },
      new Map(),
      'Milltown',
      living,
    );
    expect(told.facts).toEqual([
      {
        fact: 'No town property tax on your home. In 2025 Milltown charged $0 and Oldtown $272.10.',
        source: 'https://www.milltown.gov/tax',
      },
    ]);
    expect(
      storedLine({ say: 'No town tax.', facts: told.facts, shots }, new Map(), 'Milltown').facts,
    ).toEqual(told.facts);
    expect(storedLine({ say: 'A park.', shots }, new Map(), 'Milltown', living)).not.toHaveProperty(
      'facts',
    );
  });
});
