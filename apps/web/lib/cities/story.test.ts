import { describe, expect, it } from 'vitest';
import {
  buildCityStoryPrompt,
  parseCityStory,
  requiredFigures,
  researchPlaces,
  storyOrder,
  storyProblems,
  withResearch,
} from './story';

const beat = (
  chapter: string,
  seconds: number,
  highlights: string[] = [],
  figures: string[] = [],
) => ({
  chapter,
  seconds,
  say: 'A line from 1839.',
  highlights,
  shots: ['a picture'],
  figures: figures.map((value) => ({ value, label: 'x' })),
});
type Beat = ReturnType<typeof beat>;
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
  beats: Beat[],
  schools = [school('S1', 'elementary'), school('S2', 'middle'), school('S3', 'high')],
) => ({
  angle: 'A mill town on a river.',
  tone: 'Unhurried.',
  spine: { name: 'The river', why: 'Everything runs to it.' },
  opening: 'The mill dam.',
  hook: { story: "A president's mother married here.", highlight: 'H1' },
  signature: 'Mill Town',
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
const good: Beat[] = [
  beat('overview', 10, ['H1'], ['#3']),
  beat('signature', 12),
  beat('outdoor', 10),
  beat('downtown', 8),
  beat('schools', 10, ['S1', 'S2'], ['Top 2%']),
  beat('schools', 10, ['S3']),
  beat('homes', 10, [], ['$567,100']),
  beat('homes', 9, [], ['$1,810', '$128,654']),
  beat('commute', 8, [], ['~33 min']),
  beat('commute', 8, [], ['27 min']),
];
/** As much of a checked profile as the rules read. */
const facts = {
  rankings: [{ rank: '#3', title: 'Best Places to Live', scope: 'in Georgia' }],
  stats: [
    { label: 'Median rent', value: '$1,810' },
    { label: 'Average trip to work', value: '27 min' },
  ],
  compare: {
    rows: [
      { label: 'Median household income', city: { display: '$128,654' } },
      { label: 'Median home value', city: { display: '$567,100' } },
    ],
  },
  gettingAround: [
    { label: 'Downtown Atlanta · 22 mi', value: 'about 33 min without traffic' },
    { label: 'Average trip to work', value: '27 min · ACS 2020–2024' },
  ],
  education: {
    schools: [
      { name: 'Mountain Park Elementary', detail: "Top 2% of Georgia's elementary schools" },
    ],
    rows: [],
  },
  history: [{ year: '1839' }],
};
const parsed = (beats: Beat[], schools?: ReturnType<typeof school>[]) => {
  const s = parseCityStory(answer(beats, schools));
  if ('error' in s) throw new Error(s.error);
  return s;
};

describe('parseCityStory', () => {
  it('keeps highlights of a known chapter, beats with words, the hook and the figures', () => {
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
    expect(story.beats).toHaveLength(10);
    expect(story.beats[7]?.figures.map((f) => f.value)).toEqual(['$1,810', '$128,654']);
    expect(story.hook.highlight).toBe('H1');
    expect(story.signature).toBe('Mill Town');
  });
  it('says why an answer is not a story', () => {
    expect(parseCityStory({ highlights: [], beats: [] })).toEqual({
      error: 'the answer held 0 highlight(s) and 0 beat(s)',
    });
  });
});

describe('storyProblems', () => {
  it('passes a 95-second film in its shares, schools at every level, every figure shown', () => {
    const story = parsed(good);
    expect(storyOrder(story)).toBe('Overview → Life → Schools → Homes → Commute');
    expect(storyProblems(story, [], facts)).toEqual([]);
  });
  it('holds Life to its share — the owner found 33% too long', () => {
    const long = [...good.slice(0, 2), beat('outdoor', 16), beat('events', 17), ...good.slice(4)];
    expect(storyProblems(parsed(long), [])).toContain(
      'the Life section runs 33 s, 30% of the film — it takes 15% to 22%',
    );
  });
  it('wants each compared section to put its own figures on screen, and only checked ones', () => {
    const zillow = good.map((b, i) =>
      i === 7 ? { ...b, figures: [{ value: '$697,398', label: 'Zillow ZIP average' }] } : b,
    );
    const problems = storyProblems(parsed(zillow), [], facts);
    expect(problems).toContain(
      `beat 8's callout "$697,398" is not in FIGURES — a callout prints a checked figure exactly`,
    );
    expect(problems).toContain(
      "the Homes section puts no callout of the median rent on screen — every city's does",
    );
    expect(problems).toContain(
      "the Homes section puts no callout of the median household income on screen — every city's does",
    );
  });
  it('wants two beats each for Schools, Homes and Commute', () => {
    const one = [...good.slice(0, 8), beat('commute', 16, [], ['~33 min', '27 min'])];
    expect(storyProblems(parsed(one), [], facts)).toContain(
      'Commute has 1 beat(s) — it is told in 2',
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
  it('refuses praise, an empty beat, people, traffic, one house, and a missing hook', () => {
    const story = parsed([
      { ...(good[0] as Beat), say: 'A vibrant suburb.' },
      { ...(good[1] as Beat), say: 'It is lovely here.', highlights: [] },
      ...good.slice(2, 8),
      {
        ...(good[8] as Beat),
        shots: ['traffic on Georgia 400', 'a portrait of the mayor', 'a classic brick home'],
      },
      good[9] as Beat,
    ]);
    story.hook = { story: '', highlight: '' };
    const problems = storyProblems(story, [], facts);
    expect(problems).toEqual(
      expect.arrayContaining([
        'beat 1 says "vibrant" — say the fact instead',
        "beat 2 carries nothing concrete — give it a year, a figure or the place's name",
        'no hook — the one true story people tell about the city',
        `beat 9 asks for "traffic on Georgia 400" — no traffic; ask for the named road, bridge or station, or the city's streets`,
        'beat 9 asks for "a portrait of the mayor" — a picture of people is not a picture of the place; ask for the place, in use if you like',
        'beat 9 asks for "a classic brick home" — never one house; ask for a street or a neighbourhood from the air',
      ]),
    );
  });
  it('names a split section, a wrong length, a used order and an unknown highlight', () => {
    expect(
      storyProblems(
        parsed([
          ...good.slice(0, 6),
          beat('homes', 19, ['H9']),
          beat('outdoor', 6),
          ...good.slice(8),
        ]),
        [],
      ),
    ).toEqual(
      expect.arrayContaining([
        'the Life section is split — its beats must run together',
        'beat 7 names H9, which is not a highlight',
      ]),
    );
    expect(storyProblems(parsed(good.slice(0, 8)), [])[0]).toContain('add up to 79 s');
    expect(storyProblems(parsed(good), ['Overview → Life → Schools → Homes → Commute'])).toContain(
      "the order Overview → Life → Schools → Homes → Commute is another city's — choose another",
    );
  });
});

describe('a place told once (phase891)', () => {
  it('refuses a highlight under more than one beat', () => {
    const story = parsed([...good.slice(0, 1), beat('signature', 12, ['H1']), ...good.slice(2)]);
    expect(storyProblems(story, [])).toContain(
      'Old Mill Park (H1) is under beats 1, 2 — a place is told once; give each of those beats its own place',
    );
  });
});

describe('requiredFigures', () => {
  it('reads what each compared section must show from the profile', () => {
    expect(
      requiredFigures(facts).map((r) => `${r.section}: ${r.what} ${JSON.stringify(r.options)}`),
    ).toEqual([
      'Overview: a ranking [["3"]]',
      'Homes: the median home value [["567100"]]',
      'Homes: the median rent [["1810"]]',
      'Homes: the median household income [["128654"]]',
      `Commute: downtown Atlanta's drive in minutes [["33"]]`,
      'Commute: the average trip to work [["27"]]',
      `Schools: a school's standing in the state [["2"]]`,
    ]);
  });
  it('asks nothing the profile does not hold', () => {
    expect(requiredFigures({})).toEqual([]);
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
    facts,
    reference: {
      city: 'Sugar Hill',
      lines: [{ chapter: 'overview', seconds: 12, say: 'Named for a bag of sugar.' }],
    },
  });
  it("lists the orders and openings other cities' films use, the same point not allowed", () => {
    expect(prompt).toContain('Overview → Life → Schools → Homes → Commute   (Suwanee)');
    expect(prompt).toContain('Suwanee: Most suburbs just spread.');
    expect(prompt).toContain('the same words are fine; the same point is not');
    expect(prompt).toContain('90 to 116 seconds');
  });
  it('carries the checked figures, the compared sections, the reference and the hook', () => {
    expect(prompt).toContain('"value":"$1,810"');
    expect(prompt).toContain('Beat 2: the median rent and household income');
    expect(prompt).toContain('a career or trade school does not count');
    expect(prompt).toContain('A FILM THE OWNER LIKES — Sugar Hill');
    expect(prompt).toContain('THE HOOK');
    expect(prompt).toContain('Life 15%–22%');
  });
  it('hands a kept story to the model to revise', () => {
    const revise = buildCityStoryPrompt({
      name: 'Roswell',
      state: 'GA',
      others: [],
      base: { spine: { name: 'History you can live in' } },
    });
    expect(revise).toContain('KEPT ITS STORY');
    expect(revise).toContain('History you can live in');
  });
});

describe('the commute pictures', () => {
  it('refuses a highway — its photos are traffic', () => {
    const story = parsed([
      ...good.slice(0, 8),
      {
        ...(good[8] as Beat),
        shots: ['empty lanes of Georgia State Route 400 on a clear morning'],
      },
      { ...(good[9] as Beat), shots: ['the bridge over the Chattahoochee on Atlanta Street'] },
    ]);
    expect(storyProblems(story, [], facts)).toEqual([
      'beat 9 asks for "empty lanes of Georgia State Route 400 on a clear morning" — a highway\'s pictures are traffic; ask for a place inside the city people pass on the way',
    ]);
  });
  it("carries the owner's notes into a revision", () => {
    const prompt = buildCityStoryPrompt({
      name: 'Roswell',
      state: 'GA',
      others: [],
      base: { spine: { name: 'x' } },
      notes: 'Open on the river itself.',
    });
    expect(prompt).toContain("CHANGE THIS IN IT — the owner's notes");
    expect(prompt).toContain('Open on the river itself.');
  });
});

describe('a direction set from research (phase875)', () => {
  const places = researchPlaces([
    {
      name: 'Old Mill Park',
      kind: 'signature',
      fact: 'The mill opened in 1839 on Vickery Creek.',
      url: 'https://roswellgov.com/mill',
      quote: 'the mill opened in 1839',
      film_priority: 'hero',
      visual_hook: 'The dam from the covered bridge.',
    },
    { name: 'Azalea Park', kind: 'outdoors', fact: 'A river park.' },
  ]);
  it('numbers the places R1, R2 … with what research said for the film', () => {
    expect(places.map((p) => p.id)).toEqual(['R1', 'R2']);
    expect(places[0]).toMatchObject({ priority: 'hero', hook: 'The dam from the covered bridge.' });
  });
  it('gives the model the places and takes its search away', () => {
    const prompt = buildCityStoryPrompt({
      name: 'Roswell',
      state: 'GA',
      others: [],
      research: { places, context: { tradeoffs: [{ fact: 'No rail station.' }] } },
    });
    expect(prompt).toContain('Do not search, and add no place or fact of your own.');
    expect(prompt).not.toContain('Search the web');
    expect(prompt).toContain('"id":"R1","name":"Old Mill Park"');
    expect(prompt).toContain('No rail station.');
  });
  it("takes each highlight's name and fact from research, and refuses one it does not hold", () => {
    const story = parsed(good);
    const set = withResearch(
      {
        ...story,
        highlights: story.highlights.map((h) =>
          h.id === 'H1' ? { ...h, id: 'R1', name: 'The mill' } : h,
        ),
      },
      places,
    );
    const mill = set.highlights.find((h) => h.id === 'R1');
    expect(mill?.name).toBe('Old Mill Park');
    expect(mill?.facts).toEqual([
      {
        text: 'The mill opened in 1839 on Vickery Creek.',
        url: 'https://roswellgov.com/mill',
        quote: 'the mill opened in 1839',
      },
    ]);
    const problems = storyProblems(set, [], undefined, places);
    expect(problems).toContain(
      'S1 "elementary school" is not one of RESEARCH\'s places — choose by RESEARCH id',
    );
  });
  it('refuses a place without the photos to show it, and tells the model each count (phase892)', () => {
    const counted = researchPlaces([
      { name: 'The Boardwalk', kind: 'signature', fact: 'Opened in 2026.', photos: 0 },
      { name: 'Barnwell Elementary', kind: 'schools', fact: 'K–5.', photos: 1 },
    ]);
    const story = parsed(good);
    const chosen = {
      ...story,
      highlights: story.highlights.slice(0, 2).map((h, i) => ({ ...h, id: `R${i + 1}` })),
    };
    const problems = storyProblems(chosen, [], undefined, counted);
    expect(problems).toContain(
      'The Boardwalk (R1) has 0 usable photo(s) — the film needs 3 to show it; choose a place that has them',
    );
    expect(problems.some((p) => p.includes('Barnwell'))).toBe(false);
    const prompt = buildCityStoryPrompt({
      name: 'Johns Creek',
      state: 'GA',
      others: [],
      research: { places: counted },
    });
    expect(prompt).toContain('"photos":0');
    expect(prompt).toContain('choose only places with 3 or more (a school 1 or more)');
  });
});
