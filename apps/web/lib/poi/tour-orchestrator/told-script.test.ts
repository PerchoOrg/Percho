import { describe, expect, it } from 'vitest';
import { roomForLines } from './line-room';
import { onScreenS } from './scheduler';
import {
  type ScriptAsk,
  claimsItsOwn,
  fillLines,
  fillTold,
  keepStops,
  readScript,
  scriptPrompt,
  toldSeconds,
  toldShots,
  withoutPaperwork,
} from './told-script';

const shot = (photo_id: string, poi_id: string, engine = 'kenburns') => ({
  photo_id,
  poi_id,
  engine,
  duration_s: 3,
});
type S = ReturnType<typeof shot>;
const home = {
  id: 'home',
  home: true,
  name: 'Oakhurst',
  shots: [shot('roofs', 'own'), shot('street', 'own')],
  seen: ['roofs', 'a street of porches'],
};
const stop = (id: string, ...photos: string[]) => ({
  id,
  home: false,
  name: id,
  shots: photos.map((p) => shot(p, id)),
  seen: photos,
});
const ask: ScriptAsk<S> = {
  name: 'Oakhurst',
  city: 'Decatur',
  state: 'GA',
  voice: 'One voice.',
  brief: 'THE FIRST MONTH',
  mustKnow: 'how it began',
  stops: [home, stop('solarium', 'sign'), stop('gym', 'rowers', 'sleds'), home],
  facts: {
    neighborhood: [{ fact: 'A trolley line split here.', source: 'https://a.org' }],
    places: { solarium: { facts: [{ fact: 'It was a hospital.', source: 'https://b.org' }] } },
  },
  seconds: 90,
  year: 2026,
  unseenSchools: [],
};
const words = (n: number) => `${Array(n).fill('word').join(' ')}.`;
const script = (lines: unknown[]) => JSON.stringify({ lines });
const first = { stop: 1, text: 'Your boxes are on the porch.', pictures: ['p1'] };
const end = { stop: 4, text: 'That porch looks like a stage.', pictures: ['p2'] };

describe('the community’s Facts in a script (phase1347)', () => {
  const own = [
    {
      side: 'good' as const,
      line: 'Swim for the Barracudas',
      why: 'Club members ages 5–18 can compete.',
      source: 'https://club.org',
    },
    {
      side: 'watch' as const,
      line: 'The pool costs extra',
      why: 'A private club owns it.',
      source: 'https://hoa.org',
    },
  ];
  const withFacts = { ...ask, own };

  it('gives them to the long prompt with their own ids, and leaves main’s prompt as it was', () => {
    const p = scriptPrompt(withFacts);
    expect(p).toContain('[c1] + Swim for the Barracudas. Club members ages 5–18 can compete.');
    expect(p).toContain('[c2] − The pool costs extra.');
    expect(p).toContain('THESE COME BEFORE ANY OTHER FACT OF THE COMMUNITY');
    expect(p).toContain('A BUYER MUST COME AWAY KNOWING');
    expect(scriptPrompt(ask)).not.toContain('SIX MONTHS');
  });

  it('asks the short prompt for what may never be said and the film’s room, and for no order of thought', () => {
    const p = scriptPrompt({ ...withFacts, slim: 'It is told the way a guide shows a place.' });
    expect(p).toContain('WHAT MAY NEVER BE SAID');
    expect(p).toContain(
      'These are the heart of the film, and most of what it tells of them is good.',
    );
    expect(p).toContain('"stops": [1]');
    expect(p).not.toContain('A BUYER MUST COME AWAY KNOWING');
    expect(p).not.toContain('THE FIRST MONTH');
    expect(
      scriptPrompt({ ...withFacts, slim: 'x' }, { text: '{}', problems: ['too long'] }),
    ).toContain('- too long');
  });

  it('keeps the facts a line names, and sends back one told of everyone', () => {
    const got = readScript(
      script([
        { ...first, facts: ['c1', 'f1', 'nope'] },
        { stop: 2, text: 'It was a hospital.', pictures: ['p3'], facts: ['f2'] },
        end,
      ]),
      withFacts,
    );
    expect(got?.lines[0]?.facts?.map((f) => f.id)).toEqual(['c1', 'f1']);
    expect(got?.lines[0]?.facts?.[0]).toMatchObject({ own: true, source: 'https://club.org' });
    expect(got?.lines[1]?.facts).toEqual([
      { id: 'f2', fact: 'It was a hospital.', source: 'https://b.org' },
    ]);
    expect(got?.problems).toEqual([
      'stop 1 tells [c1] of everyone: it is so for its members, as the fact says',
    ]);
  });

  it('lets one thought of the short prompt take in several stops, three pictures of each at most', () => {
    const slim = { ...withFacts, slim: 'x' };
    const got = readScript(
      script([
        first,
        {
          stops: [2, 3],
          text: 'A hospital then, a gym now.',
          pictures: ['p3', 'p4', 'p5'],
        },
      ]),
      slim,
    );
    expect(got?.lines.map((l) => [l.stop, l.shots.map((s) => s.photo_id)])).toEqual([
      [1, ['roofs']],
      [2, ['sign', 'rowers', 'sleds']],
    ]);
    // Where it ends is the writer's; a long prompt's film ends on its last stop.
    expect(got?.problems).toEqual([]);
    expect(
      readScript(script([first, { stop: 2, text: 'A hospital.', pictures: ['p3'] }]), ask)
        ?.problems,
    ).toEqual(['the last stop is left out']);
  });
});

describe('the good and the not so good (phase1347)', () => {
  const own = [
    { side: 'good' as const, line: 'Three pools', why: 'A slide too.', source: 'https://club.org' },
    {
      side: 'watch' as const,
      line: 'The pool costs extra',
      why: 'A club owns it.',
      source: 'https://hoa.org',
    },
    {
      side: 'watch' as const,
      line: 'A fee at the purchase',
      why: 'Paid once.',
      source: 'https://hoa.org',
    },
  ];
  const slim = { ...ask, own, slim: 'x' };
  const at = (stop: number, facts: string[], pictures: string[]) => ({
    stop,
    text: 'Something is said here.',
    pictures,
    facts,
  });

  it('says so in the short prompt, and holds the film to it', () => {
    expect(scriptPrompt(slim)).toContain('THE GOOD AND THE NOT SO GOOD');
    expect(scriptPrompt(slim)).toContain('2 such lines in the film at most');
    const got = readScript(
      script([
        at(1, ['c2'], ['p1']),
        at(2, ['c1', 'c2'], ['p3']),
        at(3, ['c3'], ['p4']),
        at(4, ['c1'], ['p2']),
      ]),
      slim,
    );
    expect(got?.problems).toEqual([
      'the film opens on a catch: open on something a buyer is glad of',
      '3 lines tell a catch: 2 at most, the others are on the page',
      'stops 1 and 2 tell a catch one after another',
      'stops 2 and 3 tell a catch one after another',
    ]);
  });

  it('sends back a film that leaves most of its pictures out', () => {
    const many = {
      ...slim,
      stops: [
        home,
        ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => stop(id, `${id}1`, `${id}2`, `${id}3`)),
        home,
      ],
    };
    const thin = readScript(
      script([first, { stop: 8, text: 'Home again.', pictures: ['p2'] }]),
      many,
    );
    expect(thin?.problems.join(' ')).toMatch(/shows 2 pictures and has room for about 20/);
  });

  it('plays the pictures of a line with no words under the line before', () => {
    const got = readScript(
      script([first, { stops: [2, 3], text: '', pictures: ['p3', 'p4'] }, { ...end, facts: [] }]),
      slim,
    );
    expect(got?.lines.map((l) => l.shots.map((x) => x.photo_id))).toEqual([
      ['roofs', 'sign', 'rowers'],
      ['street'],
    ]);
  });

  it('says where the community sits, as main’s prompt does', () => {
    const where = {
      sits: 'Unincorporated Cobb, by Vinings.',
      places: [{ name: 'Vinings', miles: 2 }],
    };
    expect(scriptPrompt({ ...slim, where })).toContain('WHERE IT SITS');
    expect(scriptPrompt(slim)).not.toContain('WHERE IT SITS');
  });

  it('sends back a district’s word for its schools', () => {
    const got = readScript(
      script([first, { stop: 2, text: 'Both are in the same school cluster.', pictures: ['p3'] }]),
      slim,
    );
    expect(got?.problems).toContain('stop 2 says "cluster": say which school comes after which');
  });

  it('passes a film that opens and ends on the good, a catch beside its good thing', () => {
    const got = readScript(
      script([
        at(1, ['c1'], ['p1']),
        at(2, ['f2'], ['p3']),
        at(3, ['c1', 'c2'], ['p4']),
        at(4, [], ['p2']),
      ]),
      slim,
    );
    expect(got?.problems).toEqual([]);
    // The long prompt is not held to it.
    expect(
      readScript(script([at(1, ['c2'], ['p1']), at(4, [], ['p2'])]), { ...ask, own })?.problems,
    ).toEqual([]);
  });
});

describe('scriptPrompt', () => {
  it('numbers the facts and shows the neighborhood its pictures at both ends', () => {
    const p = scriptPrompt(ask);
    expect(p).toContain('[f2] It was a hospital.');
    expect(p.match(/\(p2\) a street of porches/g)).toHaveLength(2);
    expect(p).not.toContain('YOUR LAST TRY');
    expect(scriptPrompt(ask, { text: '{}', problems: ['too long'] })).toContain('- too long');
  });

  it('forbids claiming a picture of the community only where there is none', () => {
    const none = 'THERE IS NO PICTURE OF OAKHURST ITSELF';
    expect(scriptPrompt(ask)).not.toContain(none);
    const pool = { ...stop('pool', 'water'), own: true };
    expect(scriptPrompt({ ...ask, stops: [pool, stop('gym', 'rowers')] })).not.toContain(none);
    expect(scriptPrompt({ ...ask, stops: [stop('gym', 'rowers')] })).toContain(none);
    expect(scriptPrompt(ask)).toContain('A plan is not a place');
  });
});

describe('a community no picture shows', () => {
  it('is not told by what somebody planned', () => {
    const facts = [
      { fact: "Meritage's 2020 plan put the pool at the back." },
      { fact: 'The developer proposed one way in.' },
      { fact: 'Building it brought David Weekley Homes back to north Forsyth.' },
      { fact: 'The county lists the amenity site at 2808 Sweet Red Circle.', kind: 'record' },
      { fact: 'A creek marked the western edge of the land.', kind: 'history' },
    ];
    expect(withoutPaperwork(facts)).toEqual([facts[4]]);
  });
  it('does not claim its own things over another place', () => {
    const own = 'The new neighborhood has its own fishing lake, pool and playground.';
    expect(claimsItsOwn(own, 'Settingdown Farms')).toBe(true);
    expect(claimsItsOwn('Vines (West) has a pool.', 'Vines (West)')).toBe(true);
    expect(claimsItsOwn('From the playground it is a mile to Apremont.', 'Apremont')).toBe(false);
    const text = `The gym is a mile from Oakhurst. ${own}`;
    const gym = stop('gym', 'rowers', 'sleds');
    const lines = script([{ stop: 1, text, pictures: ['p1'] }]);
    const s = readScript(lines, { ...ask, stops: [gym] });
    expect(s?.lines[0]?.text).toBe('The gym is a mile from Oakhurst.');
    expect(s?.problems.join()).toContain("Oakhurst's own over a picture of another place");
    // With its own pictures on screen it may.
    const shown = readScript(lines, { ...ask, stops: [gym, home] });
    expect(shown?.lines[0]?.text).toBe(text);
  });
});

describe('readScript', () => {
  it('finds each line its pictures, the neighborhood lending one', () => {
    const s = readScript(
      script([first, { stop: 2, text: 'This was a hospital.', pictures: ['p3', 'p2'] }, end]),
      ask,
    );
    expect(s?.lines[1]?.shots.map((x) => x.photo_id)).toEqual(['sign', 'street']);
    // The last line asked for the picture already used; it has none left of its own.
    expect(s?.problems.join()).toContain('stop 4 has no picture of its own left');
  });

  it('gives a long line more of its own pictures, and says when there are none', () => {
    const gym = readScript(
      script([first, { stop: 3, text: words(18), pictures: ['p4'] }, end]),
      ask,
    );
    expect(gym?.lines[1]?.shots.map((x) => x.photo_id)).toEqual(['rowers', 'sleds']);
    expect(gym?.problems).toEqual([]);
    const one = readScript(
      script([first, { stop: 2, text: words(18), pictures: ['p3'] }, end]),
      ask,
    );
    expect(one?.problems.join()).toContain('stop 2 has 18 words over 1 picture(s): 9 at most');
  });

  it('says how the school years run, and never promises the listener one', () => {
    const s = readScript(
      script([
        first,
        {
          stop: 3,
          text: 'Oakhurst feeds into Fifth Avenue. Your child will attend both.',
          pictures: ['p4'],
        },
        end,
      ]),
      ask,
    );
    expect(s?.lines[1]?.text).toBe('Oakhurst feeds into Fifth Avenue.');
    expect(s?.problems).toHaveLength(1);
  });

  it('misses the last stop, a school unnamed, and a film too long', () => {
    const s = readScript(script([first, { stop: 3, text: words(28), pictures: ['p4', 'p5'] }]), {
      ...ask,
      seconds: 10,
      unseenSchools: ['Beacon Hill Middle School'],
    });
    const said = s?.problems.join() ?? '';
    expect(said).toContain('the last stop is left out');
    expect(said).toContain('Beacon Hill Middle School is not named');
    expect(said).toContain('10 at most');
  });

  it('asks again for a line that names a year the film will outlive', () => {
    const at = (text: string) =>
      readScript(script([first, { stop: 2, text, pictures: ['p3'] }, end]), ask)?.problems;
    expect(at('In 2026, two hundred bands played.')?.join()).toContain('stop 2 says 2026');
    expect(at('It opened in 2018.')).toEqual([]);
  });

  it('keeps what the writer found the place turns on, and gives a guide its miles', () => {
    const s = readScript(
      JSON.stringify({
        turns_on: 'porches',
        lines: [first, { stop: 2, text: 'This was a hospital.', pictures: ['p3'] }, end],
      }),
      ask,
    );
    expect(s?.theme).toBe('porches');
    const guided = {
      ...ask,
      stops: ask.stops.map((x) => (x.id === 'gym' ? { ...x, away: '0.6 mi' } : x)),
      others: ['begins: "Day one."'],
    };
    const p = scriptPrompt(guided);
    expect(p).toContain('STOP 3 — gym [0.6 mi]');
    expect(p).toContain('Miles are in square brackets');
    expect(p).toContain('- begins: "Day one."');
    expect(scriptPrompt(ask)).not.toContain('Miles are in square brackets');
  });

  it('is null when it was no script', () => {
    expect(readScript('sorry', ask)).toBeNull();
    expect(readScript('{"lines": []}', ask)).toBeNull();
  });
});

describe('toldShots', () => {
  it('holds each picture as long as its sentence', () => {
    const shots = toldShots([
      {
        stop: 2,
        text: 'This was it. It was so for a very long time and nobody minded.',
        shots: [shot('a', 'x'), shot('b', 'x', 'seedance')],
      },
    ]);
    expect(shots.map((s) => s.stop)).toEqual([2, 2]);
    expect(shots[0]?.duration_s).toBeLessThan(shots[1]?.duration_s ?? 0);
    expect(shots[1]?.engine).toBe('kenburns');
    // 14 words at the narrator's pace, and the gap after them.
    expect(onScreenS(shots.map((s) => s.duration_s))).toBeGreaterThan(14 / 2.3 + 0.35);
  });

  it('counts the room the plan will make for a sentence longer than a still', () => {
    const lines = [
      { stop: 1, text: `Short one. ${words(26)}`, shots: [shot('a', 'x'), shot('b', 'x')] },
    ];
    const shots = toldShots(lines);
    const again = roomForLines(shots, [{ text: lines[0]?.text, startClip: 0, endClip: 1 }], 8);
    expect(again.map((s) => s.duration_s)).toEqual(shots.map((s) => s.duration_s));
  });
});

describe('fillLines', () => {
  const gym = stop('gym', 'rowers', 'sleds', 'ropes');
  const held = (lines: Parameters<typeof toldShots<S>>[0]) =>
    toldShots(lines).map((s) => s.duration_s);

  it('gives a still held long another picture of its place, under the same words', () => {
    const lines = [{ stop: 1, text: words(16), shots: [gym.shots[0] as S] }];
    expect(held(lines)).toEqual([8]);
    const filled = fillLines(lines, [gym], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['rowers', 'sleds']);
    expect(filled[0]?.text).toBe(lines[0]?.text);
    expect(Math.max(...held(filled))).toBeLessThanOrEqual(5);
    expect(onScreenS(held(filled))).toBeLessThanOrEqual(onScreenS(held(lines)));
  });

  it('splits the long sentence, not the short one beside it', () => {
    const lines = [
      { stop: 1, text: `Short one. ${words(14)}`, shots: [gym.shots[0] as S, gym.shots[1] as S] },
    ];
    const filled = fillLines(lines, [gym], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['rowers', 'sleds', 'ropes']);
    expect(held(filled)[0]).toBe(held(lines)[0]);
  });

  it('shows no picture twice, and leaves a place with no more as it is', () => {
    const lines = [
      { stop: 1, text: words(16), shots: [home.shots[0] as S] },
      { stop: 2, text: words(16), shots: [home.shots[1] as S] },
      { stop: 3, text: words(16), shots: [shot('sign', 'solarium')] },
    ];
    const filled = fillLines(lines, [home, home, stop('solarium', 'sign')], 90);
    expect(filled.map((line) => line.shots.map((s) => s.photo_id))).toEqual([
      ['roofs'],
      ['street'],
      ['sign'],
    ]);
  });

  it('leaves out a picture that would make the film longer', () => {
    // Ten words are 5.5 seconds over one still and 6 over two.
    const lines = [{ stop: 1, text: words(10), shots: [gym.shots[0] as S] }];
    expect(fillLines(lines, [gym], 5)[0]?.shots).toHaveLength(1);
    expect(fillLines(lines, [gym], 90)[0]?.shots).toHaveLength(2);
  });

  it("gives the community's opening what no line tells of its own, and its pool's line nothing of the courts", () => {
    const own = (id: string, ...photos: string[]) => ({ ...stop(id, ...photos), own: true });
    const stops = [home, own('pool', 'lanes'), own('courts', 'nets', 'lights')];
    const lines = [
      { stop: 1, text: words(40), shots: home.shots as S[] },
      { stop: 2, text: words(16), shots: [shot('lanes', 'pool')] },
    ];
    const filled = fillLines(lines, stops, 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['roofs', 'nets', 'street', 'lights']);
    expect(filled[1]?.shots.map((s) => s.photo_id)).toEqual(['lanes']);
  });

  it('lets the line that names an unseen school run as long as a still may', () => {
    const schools = { ...ask, unseenSchools: ['Beacon Hill Middle School'] };
    const at = (text: string) =>
      readScript(script([first, { stop: 2, text, pictures: ['p3'] }, end]), schools)?.problems;
    expect(at(`Beacon Hill Middle is close by too. ${words(9)}`)).toEqual([]);
    expect(at(words(16))?.join()).toContain('16 words over 1 picture(s): 9 at most');
    expect(scriptPrompt(schools)).toContain('That line may have 16 words over one picture');
  });

  it('plays three pictures of a place and no more, and of the community as many as it has', () => {
    const park = stop('park', 'lawn', 'pond', 'swings', 'bridge');
    const lines = [{ stop: 1, text: words(40), shots: [park.shots[0] as S, park.shots[1] as S] }];
    expect(fillLines(lines, [park], 90)[0]?.shots.map((s) => s.photo_id)).toEqual([
      'lawn',
      'swings',
      'pond',
    ]);
    const own = {
      ...home,
      shots: ['roofs', 'street', 'porch', 'gate', 'lawns'].map((x) => shot(x, 'own')),
    };
    const opening = [{ stop: 1, text: words(40), shots: [own.shots[0] as S] }];
    expect(fillLines(opening, [own], 90)[0]?.shots).toHaveLength(5);
  });

  it('asks the writer for a picture every three or four seconds, as far as the pictures go', () => {
    // Five pictures in all: two of the neighborhood, one sign, two of the gym.
    const p = scriptPrompt(ask);
    expect(p).toContain('about 37 words in all, never over 47');
    expect(p).toContain('about 7 of them, three to four and a half seconds each');
    expect(p).toContain('never more than 3 of one place');
    expect(p).toContain('over one picture has 9 words at most; over two, 19; over three, 30;');
    const many = {
      ...ask,
      stops: [
        home,
        ...'abcdefghijkl'.split('').map((x) => stop(x, `${x}1`, `${x}2`, `${x}3`, `${x}4`)),
      ],
    };
    expect(scriptPrompt(many)).toContain('about 26 of them');
    expect(scriptPrompt(many)).toContain('the time is the only limit');
    expect(scriptPrompt(many)).not.toMatch(/\d+ to \d+ stops/);
  });

  it('shares a line out evenly when one of its pictures is left long beside a short one', () => {
    const pool = stop('pool', 'lanes', 'slide');
    const lines = [{ stop: 1, text: `${words(16)} Permanent marker.`, shots: pool.shots as S[] }];
    expect(held(lines)).toEqual([7.5, 2]);
    const filled = fillLines(lines, [pool], 90);
    expect(filled[0]?.shots.map((s) => s.photo_id)).toEqual(['lanes', 'slide']);
    expect(Math.max(...held(filled))).toBeLessThanOrEqual(5);
    expect(onScreenS(held(filled))).toBeLessThanOrEqual(onScreenS(held(lines)));
  });

  it('does not cut a clip made before, which is as long as it is', () => {
    const clip = { ...shot('rowers', 'gym'), clip_s: 6 };
    const lines = [{ stop: 1, text: words(10), shots: [clip as S] }];
    expect(fillLines(lines, [gym], 90)[0]?.shots).toHaveLength(1);
  });
});

describe('fillTold', () => {
  const gym = stop('gym', 'rowers', 'sleds');
  const film = [
    { ...shot('roofs', 'own'), stop: 1 },
    { ...shot('rowers', 'gym'), stop: 4 },
  ];
  const script = {
    sections: [
      { index: 0, startClip: 0, endClip: 0 },
      { index: 1, startClip: 1, endClip: 1 },
    ],
    segments: [
      { index: 0, text: words(16) },
      { index: 1, text: words(16) },
    ],
  };

  it("adds pictures under a film's own lines, each shot under its line's number", () => {
    const shots = fillTold(film, script, [home, gym], 90);
    expect(shots?.map((s) => s.photo_id)).toEqual(['roofs', 'street', 'rowers', 'sleds']);
    expect(shots?.map((s) => s.stop)).toEqual([1, 1, 4, 4]);
  });

  it('gives nothing to a line whose place the pool no longer holds', () => {
    const shots = fillTold(film, script, [gym], 90);
    expect(shots?.map((s) => s.photo_id)).toEqual(['roofs', 'rowers', 'sleds']);
  });

  it('is null for a film that was not cut to a script, or has a silent section', () => {
    expect(fillTold([shot('roofs', 'own'), film[1] as S], script, [home, gym], 90)).toBeNull();
    expect(
      fillTold(film, { ...script, segments: [script.segments[0]] as never }, [home, gym], 90),
    ).toBeNull();
  });
});

describe('toldSeconds', () => {
  it('runs as its telling runs, and longer while there are pictures for it, to ninety', () => {
    const places = (n: number) =>
      Array.from({ length: n }, (_, i) => stop(`p${i}`, `${i}a`, `${i}b`, `${i}c`, `${i}d`));
    // Two of the neighborhood, counted once though it opens and closes the film.
    expect(toldSeconds(65, [home, ...places(2), home])).toBe(65);
    // Three of a place, never its fourth: 2 + 7 × 3 = 23 pictures.
    expect(toldSeconds(65, [home, ...places(7)])).toBe(81);
    expect(toldSeconds(65, [home, ...places(12)])).toBe(90);
  });
});

describe('readScript and three of a place', () => {
  const park = stop('park', 'lawn', 'pond', 'swings', 'bridge');
  const film = { ...ask, stops: [home, park, home] };
  it('keeps three of the four pictures the writer named for a place', () => {
    const s = readScript(
      script([
        first,
        { stop: 2, text: words(30), pictures: ['p3', 'p4', 'p5', 'p6'] },
        { stop: 3, text: 'That porch looks like a stage.', pictures: ['p2'] },
      ]),
      film,
    );
    expect(s?.lines[1]?.shots.map((x) => x.photo_id)).toEqual(['lawn', 'pond', 'swings']);
    expect(s?.problems).toEqual([]);
  });
});

describe('keepStops', () => {
  const film = [
    { ...shot('roofs', 'own'), stop: 1 },
    { ...shot('rowers', 'gym'), stop: 3 },
    { ...shot('sleds', 'gym'), stop: 3 },
    { ...shot('sign', 'solarium'), stop: 2 },
  ];
  it("puts a new picture of the place under the place's line", () => {
    const now = [film[0], shot('weights', 'gym'), film[2], film[3]] as S[];
    expect(keepStops(film, now).map((s) => (s as { stop?: number }).stop)).toEqual([1, 3, 3, 2]);
  });
  it("does not put the lake under the pool's line, though both are the community's", () => {
    const own = (photo: string, name: string) => ({
      ...shot(photo, 'site'),
      bucket: 'amenities',
      poi_name: name,
    });
    const club = [
      { ...own('gate', 'Legacy Park Entrance'), home: true, stop: 1 },
      { ...own('pool', 'Legacy Park Pool'), stop: 2 },
      { ...own('slide', 'Legacy Park Pool'), stop: 2 },
    ];
    const lake = [club[0], own('lake', 'Legacy Park Lake'), club[2]] as typeof club;
    expect(keepStops(club, lake).map((s) => s.photo_id)).toEqual(['gate', 'slide']);
    const lanes = [club[0], own('lanes', 'Legacy Park Pool'), club[2]] as typeof club;
    expect(keepStops(club, lanes).map((s) => s.stop)).toEqual([1, 2, 2]);
  });
  it('leaves out another place while the line has a picture, else gives it a line', () => {
    const yoga = [film[0], shot('mats', 'yoga'), film[2], film[3]] as S[];
    expect(keepStops(film, yoga).map((s) => s.photo_id)).toEqual(['roofs', 'sleds', 'sign']);
    const hall = [film[0], film[1], film[2], shot('hall', 'town-hall')] as S[];
    expect((keepStops(film, hall).at(-1) as { stop?: number }).stop).toBe(4);
  });
});
