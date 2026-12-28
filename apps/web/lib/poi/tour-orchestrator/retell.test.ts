import { describe, expect, it } from 'vitest';
import {
  type RetellAsk,
  laidShots,
  opensOnWhere,
  readRetell,
  retellPrompt,
  retellSeconds,
  saysOnlyWhere,
} from './retell';
import { onScreenS } from './scheduler';

const ask: RetellAsk = {
  name: 'Windward',
  city: 'Alpharetta',
  state: 'GA',
  telling: 'neighbor',
  mustKnow: 'how it began',
  frames: [
    { place: 'Windward Clubhouse', placeId: null, seen: 'a lawn' },
    { place: 'Windward Lake', placeId: null, seen: 'the lake', clip_s: 4 },
    { place: 'Avalon', placeId: 'avalon', seen: 'a rink' },
    { place: 'Avalon', placeId: 'avalon', seen: 'a plaza' },
  ],
  facts: {
    neighborhood: [{ fact: 'They dammed Caney Creek.', source: 'https://a.org' }],
    places: { avalon: { facts: [{ fact: 'You can skate here.', source: 'https://b.org' }] } },
  },
  seconds: 90,
  year: 2026,
  unseenSchools: [],
  opening: 'At Windward, everything turns on the lake. Inside the gate, a clubhouse.',
};
const script = (lines: unknown[]) => JSON.stringify({ lines });
const good = [
  {
    from: 1,
    to: 2,
    text: 'At Windward, everything turns on the lake. | They dammed a creek to make it.',
  },
  {
    from: 3,
    to: 4,
    text: 'At Avalon you skate all winter long. | Then the music comes back outside.',
  },
];

describe('retellPrompt', () => {
  it('gives the pictures as they stand, a place its facts once, and the opening it has', () => {
    const p = retellPrompt(ask);
    expect(p).toContain('Its 4 pictures stay');
    expect(p).toContain('2. Windward Lake: the lake (plays 4 seconds, no longer)');
    expect(p.match(/You can skate here/g)).toHaveLength(1);
    expect(p).toContain('THE FILM OPENS NOW WITH: "At Windward');
    expect(p).not.toContain('LINES WRITTEN BEFORE');
  });
});

describe('readRetell', () => {
  it('lays the lines over every picture and takes the bars out', () => {
    const s = readRetell(script(good), ask);
    expect(s?.problems).toEqual([]);
    expect(s?.lines.map((l) => [l.start, l.end])).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(s?.lines[0]?.text).toBe(
      'At Windward, everything turns on the lake. They dammed a creek to make it.',
    );
    expect(s?.lines[0]?.words).toEqual([7, 7]);
  });

  it('leaves no picture without a line, and says where one was skipped', () => {
    const s = readRetell(
      script([
        good[0],
        {
          from: 4,
          to: 4,
          text: 'Music comes back to the plaza every Friday from April to October.',
        },
      ]),
      ask,
    );
    expect(s?.lines.map((l) => [l.start, l.end])).toEqual([
      [0, 2],
      [3, 3],
    ]);
    expect(s?.problems.join()).toContain('leaves a gap');
  });

  it('asks again for a remark, and for a film cut into remarks', () => {
    const s = readRetell(script([good[0], { from: 3, to: 4, text: 'That is | a rink.' }]), ask);
    expect(s?.problems.join()).toContain('has 4 words, a remark');
    const frames = Array.from({ length: 12 }, () => ({ place: 'x', placeId: null, seen: '' }));
    const many = frames.map((_, i) => ({ from: i + 1, to: i + 1, text: 'one two '.repeat(6) }));
    expect(readRetell(script(many), { ...ask, frames })?.problems.join()).toContain('12 lines');
  });

  it('asks again for words that do not fit, a year to come and a promise', () => {
    const long = Array(40).fill('word').join(' ');
    const s = readRetell(
      script([
        { from: 1, to: 2, text: `${long} | here.` },
        { from: 3, to: 4, text: 'In 2026 you skate. | Your child will attend Avalon.' },
      ]),
      ask,
    );
    const said = s?.problems.join() ?? '';
    expect(said).toContain('at most over its pictures');
    expect(said).toContain('says 2026');
    expect(said).toContain('promises the listener a school');
    expect(readRetell('sorry', ask)).toBeNull();
  });
});

describe('a guide retells it', () => {
  it('in its own voice, with shorter lines allowed and the miles it may say', () => {
    const guided: RetellAsk = {
      ...ask,
      telling: 'guide',
      frames: ask.frames.map((f) => (f.placeId ? { ...f, away: '2.1 mi' } : f)),
    };
    const p = retellPrompt(guided);
    expect(p).toContain('brisk and exact');
    expect(p).toContain('3. Avalon [2.1 mi]: a rink');
    expect(p).toContain('4. Avalon: a plaza');
    expect(p).toContain('Miles are in square brackets');
    expect(retellPrompt(ask)).toContain('warm and dry');
    const nine = [
      { from: 1, to: 2, text: 'Windward turns on its lake, | dammed from Caney Creek.' },
      { from: 3, to: 4, text: 'Avalon is two miles off, | with a rink all winter.' },
    ];
    expect(readRetell(script(nine), guided)?.problems).toEqual([]);
    expect(readRetell(script(nine), ask)?.problems.join()).toContain('a remark');
  });
});

describe('retellSeconds', () => {
  it('is as long as the photos carry, a minute to a minute and a half', () => {
    expect([10, 18, 32].map(retellSeconds)).toEqual([60, 65, 90]);
  });
});

describe('laidShots', () => {
  it('keeps the photos and their order, a made clip at its own length', () => {
    const film = ['a', 'b', 'c', 'd'].map((photo_id, i) => ({
      photo_id,
      engine: 'kenburns',
      duration_s: 3,
      ...(i === 1 ? { clip_s: 4 } : {}),
    }));
    const lines = readRetell(script(good), ask)?.lines ?? [];
    const shots = laidShots(film, lines);
    expect(shots.map((s) => s.photo_id)).toEqual(['a', 'b', 'c', 'd']);
    expect(shots.map((s) => s.stop)).toEqual([1, 1, 2, 2]);
    expect(shots[1]?.duration_s).toBe(4);
    // 27 words at the narrator's pace, and a breath after each line.
    expect(onScreenS(shots.map((s) => s.duration_s))).toBeGreaterThan(27 / 2.3 + 0.7);
  });

  it('gives back from the long what a short one takes, and adds no half seconds', () => {
    const film = ['a', 'b', 'c'].map((photo_id) => ({
      photo_id,
      engine: 'kenburns',
      duration_s: 3,
    }));
    const text = Array(17).fill('word').join(' ');
    const [first, second, third] = laidShots(film, [
      { start: 0, end: 2, text, words: [1, 15, 1] },
    ]).map((s) => s.duration_s);
    expect(first).toBeCloseTo(2.5, 1);
    expect(third).toBeCloseTo(2.5, 1);
    // Seven and a half seconds of words, no more: the two short ones take theirs from the long one.
    expect(second).toBeGreaterThan(3.5);
    expect(onScreenS([first ?? 0, second ?? 0, third ?? 0])).toBeLessThan(9);
  });
});

describe('told from the Facts, in parts', () => {
  const parted: RetellAsk = {
    name: 'Windward',
    city: 'Alpharetta',
    state: 'GA',
    telling: 'guide',
    mustKnow: 'how it began',
    frames: [
      { place: 'Windward Lake', placeId: null, seen: 'the lake', kind: 'own' },
      { place: 'Windward Clubhouse', placeId: null, seen: 'a lawn', kind: 'own' },
      { place: 'Creek View Elementary School', placeId: 'cv', seen: 'a school', kind: 'schools' },
      { place: 'Alpharetta High School', placeId: 'ah', seen: 'a stadium', kind: 'schools' },
      { place: 'Avalon', placeId: 'avalon', seen: 'a rink', kind: 'do' },
      { place: 'Avalon', placeId: 'avalon', seen: 'a plaza', kind: 'do' },
    ],
    facts: {
      neighborhood: [],
      places: { avalon: { facts: [{ fact: 'You can skate here.', source: 'https://b.org' }] } },
    },
    own: [
      { side: 'good', line: 'You can sail on the lake', why: 'It is 195 acres', source: 'a' },
      { side: 'watch', line: 'The lake club is for members', why: 'It costs extra', source: 'b' },
    ],
    placed: {
      county: 'Fulton',
      addressCity: 'Alpharetta',
      insideAddressCity: true,
      insideOther: null,
      near: [{ name: 'Milton', side: 'northwest', miles: 4 }],
    },
    seconds: 60,
    year: 2026,
    unseenSchools: [],
  };
  const lines = [
    {
      from: 1,
      to: 2,
      text: 'Windward, in Fulton County southeast of Milton, has a lake of 195 acres. | You can sail all of it.',
      facts: ['c1'],
    },
    {
      from: 3,
      to: 4,
      text: 'Creek View Elementary comes first, | and Alpharetta High School is where the years end.',
    },
    { from: 5, to: 6, text: 'At Avalon you can skate | all through the winter.', facts: ['f1'] },
  ];

  it('gives the Facts, where it sits and the parts, and no list to cover', () => {
    const p = retellPrompt(parted);
    expect(p).toContain('[c1] + You can sail on the lake. It is 195 acres');
    expect(p).toContain('THE GOOD AND THE NOT SO GOOD');
    expect(p).toContain('- It is in Fulton County.');
    expect(p).toContain('PART — the community itself\n1. Windward Lake');
    expect(p).toContain('PART — schools\n3. Creek View Elementary School');
    expect(p).toContain('A LINE KEEPS TO ITS PART');
    expect(p).toContain('THE SCHOOLS on screen are Creek View Elementary School, Alpharetta High');
    expect(p).not.toContain('A BUYER MUST COME AWAY KNOWING');
    expect(p).not.toContain('THE COMMUNITY AS A WHOLE');
    // A film that goes from one kind to another and back has no parts to keep to.
    const mixed = { ...parted, frames: [...parted.frames].reverse() };
    expect(retellPrompt({ ...mixed, frames: [...mixed.frames, ...parted.frames] })).not.toContain(
      'PART —',
    );
  });

  it('keeps the facts a line rests on', () => {
    const s = readRetell(script(lines), parted);
    expect(s?.problems).toEqual([]);
    expect(s?.lines[0]?.facts?.map((f) => f.id)).toEqual(['c1']);
    expect(s?.lines[2]?.facts?.[0]?.fact).toBe('You can skate here.');
  });

  it('asks again for a line across two parts, a school unnamed and a first line that says no county', () => {
    const s = readRetell(
      script([
        { from: 1, to: 3, text: 'Windward has a lake. | You can sail it. | Then school.' },
        {
          from: 4,
          to: 6,
          text: 'Alpharetta High School has a stadium, | and Avalon a rink | all winter long.',
        },
      ]),
      parted,
    );
    const said = s?.problems.join('; ') ?? '';
    expect(said).toContain('the first line has 3 sentences');
    expect(said).toContain('does not say Fulton County');
    expect(said).toContain('Creek View Elementary School is on screen and not named');
    expect(said).toContain(
      'the line from 4 runs out of schools into things to do: end it at picture 4',
    );
    expect(said).toContain('the line from 1 runs out of the community itself into schools');
  });

  it('gives a part of one picture a short line of its own', () => {
    const one: RetellAsk = {
      ...parted,
      frames: [
        ...parted.frames,
        { place: 'Northside Hospital', placeId: 'h', seen: 'a hospital', kind: 'around' },
      ],
    };
    const s = readRetell(
      script([...lines, { from: 7, to: 7, text: 'Northside Hospital is two miles from home.' }]),
      one,
    );
    expect(s?.problems).toEqual([]);
    const shared = readRetell(
      script([
        lines[0],
        lines[1],
        {
          from: 5,
          to: 7,
          text: 'At Avalon you can skate | all through the winter, | by the hospital.',
        },
      ]),
      one,
    );
    expect(shared?.problems.join()).toContain('runs out of things to do into getting around');
  });

  it('asks again for a building site told as one', () => {
    const s = readRetell(
      script([
        lines[0],
        {
          ...lines[1],
          text: 'Creek View Elementary comes first, | then Alpharetta High School, under construction.',
        },
        lines[2],
      ]),
      parted,
    );
    expect(s?.problems.join()).toContain('says "under construction"');
  });

  it('asks again for a film that opens on a catch, or puts the place on the wrong side', () => {
    const s = readRetell(
      script([
        {
          ...lines[0],
          text: 'Windward sits in Fulton County, northwest of Milton. | Its lake club is for members only.',
          facts: ['c2'],
        },
        lines[1],
        lines[2],
      ]),
      parted,
    );
    const said = s?.problems.join('; ') ?? '';
    expect(said).toContain('opens on a catch');
    expect(said).toContain('Milton lies to the northwest');
  });
});

describe('a school no picture shows', () => {
  it('is named where the schools are on screen', () => {
    const ask: RetellAsk = {
      name: 'Windward',
      city: 'Alpharetta',
      state: 'GA',
      telling: 'guide',
      mustKnow: 'its schools',
      frames: [
        { place: 'Windward Lake', placeId: null, seen: 'the lake', kind: 'own' },
        { place: 'Windward Lake', placeId: null, seen: 'a dock', kind: 'own' },
        { place: 'Alpharetta High School', placeId: 'ah', seen: 'a stadium', kind: 'schools' },
      ],
      facts: { neighborhood: [], places: {} },
      seconds: 60,
      year: 2026,
      unseenSchools: ['Creek View Elementary School'],
    };
    expect(retellPrompt(ask)).toContain(
      'Creek View Elementary School, which no picture shows, is named there too',
    );
    const apart = readRetell(
      script([
        { from: 1, to: 2, text: 'Windward has a lake, | and Creek View Elementary is close by.' },
        { from: 3, to: 3, text: 'Alpharetta High School has its own stadium.' },
      ]),
      ask,
    );
    expect(apart?.problems.join()).toContain('named away from the schools on screen');
    const together = readRetell(
      script([
        { from: 1, to: 2, text: 'Windward has a lake | you can sail on all summer.' },
        { from: 3, to: 3, text: 'Creek View Elementary comes first, then Alpharetta High School.' },
      ]),
      ask,
    );
    expect(together?.problems).toEqual([]);
  });
});

describe('where it sits, in passing', () => {
  const placed = {
    county: 'Cherokee',
    addressCity: 'Canton',
    insideAddressCity: false,
    insideOther: null,
    near: [
      { name: 'Holly Springs', side: 'southeast', miles: 3 },
      { name: 'Canton', side: 'northeast', miles: 5 },
    ],
  };

  it('knows a sentence that says only where from one that says something there', () => {
    const only = (s: string) => saysOnlyWhere(s, 'BridgeMill', placed);
    expect(only("It's in Cherokee County, near Holly Springs and outside Canton.")).toBe(true);
    expect(only('BridgeMill sits in Cherokee County, about five miles southwest of Canton.')).toBe(
      true,
    );
    expect(only('Before BridgeMill, miners dug here in Cherokee County, near Holly Springs.')).toBe(
      false,
    );
    expect(only('You can eat at the clubhouse without joining.')).toBe(false);
  });

  it('asks for it inside the sentence that names the place, and never as "outside" a city', () => {
    const ask: RetellAsk = {
      name: 'BridgeMill',
      city: 'Canton',
      state: 'GA',
      telling: 'guide',
      mustKnow: 'its club',
      placed,
      frames: [
        { place: 'BridgeMill Entrance', placeId: null, seen: 'a sign', kind: 'own' },
        { place: 'BridgeMill Pool', placeId: null, seen: 'a pool', kind: 'own' },
      ],
      facts: { neighborhood: [], places: {} },
      seconds: 60,
      year: 2026,
      unseenSchools: [],
    };
    const p = retellPrompt(ask);
    expect(p).toContain('The sentence of the first line that names BridgeMill also says');
    expect(p).toContain('never a sentence of its own');
    const label = readRetell(
      JSON.stringify({
        lines: [
          {
            from: 1,
            to: 2,
            text: "You can eat at BridgeMill's clubhouse without joining. | It's in Cherokee County, near Holly Springs and outside Canton.",
          },
        ],
      }),
      ask,
    );
    const said = label?.problems.join('; ') ?? '';
    expect(said).toContain('in a sentence of its own');
    expect(said).toContain('says it is outside Canton');
    const folded = readRetell(
      JSON.stringify({
        lines: [
          {
            from: 1,
            to: 2,
            text: 'You can eat at the BridgeMill club in Cherokee County, near Holly Springs, | without ever joining it.',
          },
        ],
      }),
      ask,
    );
    expect(folded?.problems).toEqual([]);
  });
});

describe('opensOnWhere', () => {
  it('is a first line that begins at the place, by name', () => {
    expect(opensOnWhere('At Great Sky in Canton, you can swim laps.', 'Great Sky')).toBe(true);
    expect(opensOnWhere('In The Manor, the week starts at the club.', 'The Manor')).toBe(true);
    expect(opensOnWhere('You can swim laps at Great Sky in Canton.', 'Great Sky')).toBe(false);
    expect(opensOnWhere('At dusk, Great Sky goes quiet.', 'Great Sky')).toBe(false);
  });
});
