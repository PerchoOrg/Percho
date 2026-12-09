import { describe, expect, it } from 'vitest';
import { buildCityStoryPrompt, parseCityStory, storyOrder, storyProblems } from './story';

const beat = (chapter: string, seconds: number, highlights: string[] = []) => ({
  chapter,
  seconds,
  say: 'A line.',
  highlights,
  shots: ['a picture'],
});
const school = (id: string, level: string) => ({
  id,
  name: `${level} school`,
  chapter: 'schools',
  level,
  why: 'x',
  facts: [],
  shots: [],
});
const answer = (
  beats: ReturnType<typeof beat>[],
  schools = [school('S1', 'elementary'), school('S2', 'middle'), school('S3', 'high')],
) => ({
  angle: 'A mill town on a river.',
  tone: 'Unhurried.',
  spine: { name: 'The river', why: 'Everything runs to it.' },
  opening: 'The mill dam.',
  highlights: [
    {
      id: 'H1',
      name: 'Old Mill Park',
      chapter: 'signature',
      level: 'high',
      why: 'Where the town began.',
      facts: [
        {
          text: 'Built in 1839.',
          url: 'https://example.gov/mill',
          quote: 'the mill was built in 1839',
        },
        { text: '' },
      ],
      shots: ['the waterfall over the dam'],
    },
    { id: 'H2', name: 'No Chapter', chapter: 'nightlife' },
    ...schools,
  ],
  beats,
});
// 95 s: Overview 22 (23%), Life 18 (19%), Schools 20 (21%), Homes 19 (20%), Commute 16 (17%).
const good = [
  beat('overview', 10, ['H1']),
  beat('signature', 12, ['H1']),
  beat('outdoor', 10),
  beat('downtown', 8),
  beat('schools', 10, ['S1', 'S2']),
  beat('schools', 10, ['S3']),
  beat('homes', 19),
  beat('commute', 16),
];
const parsed = (beats: ReturnType<typeof beat>[], schools?: ReturnType<typeof school>[]) => {
  const s = parseCityStory(answer(beats, schools));
  if ('error' in s) throw new Error(s.error);
  return s;
};

describe('parseCityStory', () => {
  it('keeps highlights of a known chapter and beats with words; a level only on a school', () => {
    const story = parsed([...good, { ...beat('homes', 5), say: '' }]);
    expect(story.highlights.map((h) => h.name)).toEqual([
      'Old Mill Park',
      'elementary school',
      'middle school',
      'high school',
    ]);
    expect(story.highlights[0]?.level).toBeUndefined();
    expect(story.highlights[3]?.level).toBe('high');
    expect(story.highlights[0]?.facts).toHaveLength(1);
    expect(story.beats).toHaveLength(8);
  });
  it('says why an answer is not a story', () => {
    expect(parseCityStory({ highlights: [], beats: [] })).toEqual({
      error: 'the answer held 0 highlight(s) and 0 beat(s)',
    });
  });
});

describe('storyProblems', () => {
  it('passes a 95-second film in its shares, overview first, schools at every level', () => {
    const story = parsed(good);
    expect(storyOrder(story)).toBe('Overview → Life → Schools → Homes → Commute');
    expect(storyProblems(story, [])).toEqual([]);
  });
  it('holds Life to its share — the owner found 33% too long', () => {
    const long = [...good.slice(0, 2), beat('outdoor', 16), beat('events', 17), ...good.slice(4)];
    expect(storyProblems(parsed(long), [])).toContain(
      'the Life section runs 33 s, 30% of the film — it takes 15% to 22%',
    );
  });
  it('wants an elementary, a middle and a high school, each told', () => {
    const problems = storyProblems(
      parsed(good, [school('S3', 'high'), school('S9', 'college')]),
      [],
    );
    expect(problems).toContain(
      'Schools has no elementary, no middle school — name one at each level that serves the city, with its "level"',
    );
    expect(problems).toContain('college school is a school highlight no Schools beat names');
  });
  it('names a split section, a wrong length, a used order and an unknown highlight', () => {
    expect(
      storyProblems(
        parsed([
          ...good.slice(0, 6),
          beat('homes', 19, ['H9']),
          beat('outdoor', 6),
          beat('commute', 16),
        ]),
        [],
      ),
    ).toEqual(
      expect.arrayContaining([
        'the Life section is split — its beats must run together',
        'beat 7 names H9, which is not a highlight',
      ]),
    );
    expect(storyProblems(parsed(good.slice(0, 7)), [])[0]).toContain('add up to 79 s');
    expect(storyProblems(parsed(good), ['Overview → Life → Schools → Homes → Commute'])).toContain(
      "the order Overview → Life → Schools → Homes → Commute is another city's — choose another",
    );
  });
});

describe('buildCityStoryPrompt', () => {
  const prompt = buildCityStoryPrompt({
    name: 'Roswell',
    state: 'GA',
    others: [
      {
        city: 'Suwanee',
        order: 'Overview → Life → Schools → Homes → Commute',
        opening: 'Most suburbs just spread.',
      },
    ],
    reference: {
      city: 'Sugar Hill',
      lines: [{ chapter: 'overview', seconds: 12, say: 'Named for a bag of sugar.' }],
    },
  });
  it("lists the orders and openings other cities' films use", () => {
    expect(prompt).toContain('Overview → Life → Schools → Homes → Commute   (Suwanee)');
    expect(prompt).toContain('Suwanee: Most suburbs just spread.');
    expect(prompt).toContain('90 to 100 seconds');
  });
  it('carries the reference film, the shares and every school level', () => {
    expect(prompt).toContain('A FILM THE OWNER LIKES — Sugar Hill');
    expect(prompt).toContain('12s [overview] Named for a bag of sugar.');
    expect(prompt).toContain('Life 15%–22%');
    expect(prompt).toContain('an elementary, a middle and a high school');
  });
});

describe('the pictures a story asks for', () => {
  it('refuses people and a single house', () => {
    const withPeople = [
      ...good.slice(0, 7),
      {
        ...beat('commute', 16),
        shots: [
          'diners on a Canton Street patio',
          'a classic brick home with a lawn',
          'the river from the bridge',
        ],
      },
    ];
    expect(storyProblems(parsed(withPeople), [])).toEqual([
      'beat 8 asks for "diners on a Canton Street patio" — people are never the picture; ask for the place itself',
      'beat 8 asks for "a classic brick home with a lawn" — never one house; ask for a street or a neighbourhood from the air',
    ]);
  });
});

describe('a revised direction', () => {
  it('hands the kept story to the model to revise', () => {
    const prompt = buildCityStoryPrompt({
      name: 'Roswell',
      state: 'GA',
      others: [],
      base: { spine: { name: 'History you can live in' } },
    });
    expect(prompt).toContain('KEPT ITS STORY');
    expect(prompt).toContain('History you can live in');
  });
});
