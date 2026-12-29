import { describe, expect, it } from 'vitest';
import {
  openingWherePrompt,
  readOpeningWhere,
  sentenceToSay,
  wrongWay,
} from '../tour-orchestrator/opening-where';
import { citiesToName, insideOf, roomToSay, sideOf, withOpening } from './opening-where';

const fox = { lat: 33.9452, lng: -84.4423 };
const cities = [
  { name: 'Marietta', lat: 33.9526, lng: -84.5499 },
  { name: 'Sandy Springs', lat: 33.9304, lng: -84.3733 },
  { name: 'Smyrna', lat: 33.884, lng: -84.5144 },
  { name: 'Savannah', lat: 32.0809, lng: -81.0912 },
];
const ask = {
  name: 'Fox Hills',
  line: 'Marietta’s Fox Hills has seven acres of creekside parkland.',
  placed: {
    county: 'Cobb',
    addressCity: 'Marietta',
    insideAddressCity: false,
    insideOther: null,
    near: [
      { name: 'Sandy Springs', side: 'east', miles: 6 },
      { name: 'Marietta', side: 'west', miles: 7 },
    ],
  },
};
const answer = (text: string) => JSON.stringify({ text });

describe('where a community lies, by coordinates', () => {
  it('says which way a city is', () => {
    expect(sideOf(fox, cities[0] as (typeof cities)[number])).toBe('west');
    expect(sideOf(fox, cities[1] as (typeof cities)[number])).toBe('east');
    expect(sideOf(fox, { lat: 34.3, lng: -84.44 })).toBe('north');
  });

  it('names the nearest city first, the address’s own, and none across the state', () => {
    expect(citiesToName(fox, 'Marietta', cities).map((c) => c.name)).toEqual([
      'Sandy Springs',
      'Marietta',
      'Smyrna',
    ]);
    expect(citiesToName(fox, 'Savannah', cities).map((c) => c.name)).not.toContain('Savannah');
  });
});

describe('the city and the county it is in, as a fact', () => {
  const placed = { county: 'DeKalb', addressCity: 'Atlanta', insideAddressCity: false };
  it('says where it is, and nothing of its address or of whose limits it is outside', () => {
    expect(insideOf({ ...placed, insideOther: 'Chamblee' })).toBe(
      'It is in Chamblee, in DeKalb County.',
    );
    expect(insideOf({ ...placed, insideOther: null })).toBe('It is in DeKalb County.');
    expect(insideOf({ ...placed, insideAddressCity: true, insideOther: null })).toBe(
      'It is in Atlanta, in DeKalb County.',
    );
    expect(insideOf({ ...placed, county: null, insideOther: null })).toBeNull();
  });
});

describe('the first line, said again', () => {
  it('asks with what the map gives and nothing else', () => {
    const prompt = openingWherePrompt(ask);
    expect(prompt).toContain("OUTSIDE Marietta's city limits");
    expect(prompt).toContain('It is in Cobb County.');
    expect(prompt).toContain('Sandy Springs lies to the east, about 6 miles away.');
  });

  it('takes a line that says the county and a city given', () => {
    const read = readOpeningWhere(
      answer(
        'Fox Hills, in southeast Cobb County near Sandy Springs, has seven acres of creekside parkland.',
      ),
      ask,
    );
    expect(read?.problems).toEqual([]);
  });

  it('sends back a line that names a place the map did not give', () => {
    const read = readOpeningWhere(
      answer('Fox Hills, in Cobb County near Buckhead, has seven acres of creekside parkland.'),
      ask,
    );
    expect(read?.problems.join(' ')).toContain('Buckhead');
  });

  it('sends back a sentence that lost its own words, left the county out, or said minutes', () => {
    expect(
      readOpeningWhere(answer('Fox Hills is near Sandy Springs.'), ask)?.problems.join(' '),
    ).toMatch(/no longer says.*Cobb County is not said/);
    expect(
      readOpeningWhere(
        answer(
          'Fox Hills, in Cobb County ten minutes from downtown Marietta, has seven acres of creekside parkland.',
        ),
        ask,
      )?.problems.join(' '),
    ).toMatch(/minutes.*downtown/);
    expect(readOpeningWhere('no line', ask)).toBeNull();
  });

  it('writes one sentence again and puts the rest of the line back word for word', () => {
    const kirkwood = {
      ...ask,
      name: 'Kirkwood',
      line: 'Day one. Kirkwood’s streetcar days left Victorians and bungalows. Some open for October’s Tour of Homes.',
    };
    expect(sentenceToSay(kirkwood.line, 'Kirkwood')).toEqual({
      before: 'Day one.',
      sentence: 'Kirkwood’s streetcar days left Victorians and bungalows.',
      after: 'Some open for October’s Tour of Homes.',
    });
    expect(openingWherePrompt(kirkwood)).toContain(
      '"Kirkwood’s streetcar days left Victorians and bungalows."',
    );
    const read = readOpeningWhere(
      answer(
        'In Kirkwood, in Cobb County near Sandy Springs, the streetcar days left Victorians and bungalows.',
      ),
      kirkwood,
    );
    expect(read).toEqual({
      text: 'Day one. In Kirkwood, in Cobb County near Sandy Springs, the streetcar days left Victorians and bungalows. Some open for October’s Tour of Homes.',
      problems: [],
    });
    // A film that never names its place: its first sentence, and a hyphen in a name is no stranger.
    expect(sentenceToSay('The week starts at the pool. Then tennis.', 'The Manor').sentence).toBe(
      'The week starts at the pool.',
    );
    const vh = {
      ...ask,
      name: 'Virginia-Highland',
      line: 'Virginia-Highland was farmland before the Nine-Mile Circle trolley.',
    };
    expect(
      readOpeningWhere(
        answer(
          'Virginia-Highland, in Cobb County, was farmland before the Nine-Mile Circle trolley.',
        ),
        vh,
      )?.problems,
    ).toEqual([]);
  });
});

describe('which side of a city', () => {
  const near = [
    { name: 'Sandy Springs', side: 'east', miles: 4 },
    { name: 'Alpharetta', side: 'southwest', miles: 3 },
  ];
  it('takes the side opposite to where the city lies, or the one next to it', () => {
    expect(wrongWay('Fox Hills, west of Sandy Springs, has a park.', near)).toEqual([]);
    expect(wrongWay('It is on the northeast side of Alpharetta.', near)).toEqual([]);
    expect(wrongWay('It sits north of Alpharetta, near Sandy Springs.', near)).toEqual([]);
  });
  it('sends back a city put on the wrong side', () => {
    expect(wrongWay('Fox Hills, east of Sandy Springs, has a park.', near)[0]).toContain(
      'not east of it',
    );
    expect(wrongWay('It is on the south side of Alpharetta.', near)).toHaveLength(1);
  });
});

describe('the film with its first line said anew', () => {
  const shots = [
    { duration_s: 3, photo: 'a' },
    { duration_s: 3, photo: 'b' },
    { duration_s: 4, photo: 'c' },
    { duration_s: 4, engine: 'seedance', photo: 'd' },
  ];
  const lines = [
    { startClip: 0, endClip: 1, startS: 0, endS: 5.5, text: 'Old first line.', words: 3 },
    { startClip: 2, endClip: 3, startS: 5.5, endS: 13, text: 'The second line stays.', words: 4 },
  ];

  it('holds the first line’s stills longer, and no other', () => {
    const long = Array.from({ length: 22 }, (_, i) => `word${i}`).join(' ');
    const next = withOpening(shots, lines, long);
    expect(next.shots[0]?.duration_s).toBeGreaterThan(3);
    expect(next.shots.slice(2)).toEqual(shots.slice(2));
    expect(next.shots.map((s) => s.photo)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps every other line word for word, and moves it by what the first gained', () => {
    const long = Array.from({ length: 22 }, (_, i) => `word${i}`).join(' ');
    const next = withOpening(shots, lines, long);
    expect(next.lines[0]).toMatchObject({ text: long, words: 22, startS: 0 });
    expect(next.lines[1]?.text).toBe('The second line stays.');
    const gained =
      next.shots.reduce((n, s) => n + s.duration_s, 0) -
      shots.reduce((n, s) => n + s.duration_s, 0);
    expect(gained).toBeGreaterThan(0);
    expect((next.lines[1]?.startS ?? 0) - 5.5).toBeCloseTo(gained, 5);
  });

  it('gives the line only the words its stills and ninety seconds have room for', () => {
    const film = (n: number) => Array.from({ length: n }, () => ({ duration_s: 4.5 }));
    const over = (endClip: number) => [
      { startClip: 0, endClip, text: 'One two three four five six seven.', words: 7 },
    ];
    // A short film, two stills under the line: a whole clause.
    expect(roomToSay(film(10), over(1))).toBe(16);
    // Two seconds short of ninety: fewer words.
    const tight = roomToSay(film(22), over(1));
    expect(tight).toBeGreaterThan(0);
    expect(tight).toBeLessThan(16);
    // One still, held six seconds at most, cannot carry a clause more.
    expect(roomToSay(film(10), over(0))).toBe(0);
  });

  it('leaves a film alone whose first line already has room', () => {
    const next = withOpening(shots, lines, 'Old first line still.');
    expect(next.shots).toEqual(shots);
  });
});
