import { describe, expect, it } from 'vitest';
import { type RetellAsk, laidShots, readRetell, retellPrompt, retellSeconds } from './retell';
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
