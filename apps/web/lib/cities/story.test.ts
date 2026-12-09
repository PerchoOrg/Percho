import { describe, expect, it } from 'vitest';
import { buildCityStoryPrompt, parseCityStory, storyOrder, storyProblems } from './story';

const beat = (chapter: string, seconds: number, highlights: string[] = []) => ({
  chapter,
  seconds,
  say: 'A line.',
  highlights,
  shots: ['a picture'],
});
const answer = (beats: ReturnType<typeof beat>[]) => ({
  angle: 'A mill town on a river.',
  tone: 'Unhurried.',
  spine: { name: 'The river', why: 'Everything runs to it.' },
  opening: 'The mill dam.',
  highlights: [
    {
      id: 'H1',
      name: 'Old Mill Park',
      chapter: 'signature',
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
  ],
  beats,
});
const good = [
  beat('overview', 10, ['H1']),
  beat('signature', 8, ['H1']),
  beat('outdoor', 16),
  beat('downtown', 12),
  beat('schools', 16),
  beat('homes', 16),
  beat('commute', 16),
];

describe('parseCityStory', () => {
  it('keeps highlights of a known chapter and beats with words', () => {
    const story = parseCityStory(answer([...good, { ...beat('homes', 5), say: '' }]));
    if ('error' in story) throw new Error(story.error);
    expect(story.highlights.map((h) => h.name)).toEqual(['Old Mill Park']);
    expect(story.highlights[0]?.facts).toHaveLength(1);
    expect(story.beats).toHaveLength(7);
    expect(story.spine.name).toBe('The river');
  });
  it('says why an answer is not a story', () => {
    expect(parseCityStory({ highlights: [], beats: [] })).toEqual({
      error: 'the answer held 0 highlight(s) and 0 beat(s)',
    });
  });
});

describe('storyProblems', () => {
  const parsed = (beats: ReturnType<typeof beat>[]) => {
    const s = parseCityStory(answer(beats));
    if ('error' in s) throw new Error(s.error);
    return s;
  };
  it('passes a 94-second film in five sections, overview first', () => {
    const story = parsed(good);
    expect(storyOrder(story)).toBe('Overview → Life → Schools → Homes → Commute');
    expect(storyProblems(story, [])).toEqual([]);
  });
  it('names a split section, a short one, a wrong length, a used order and an unknown highlight', () => {
    const problems = storyProblems(
      parsed([
        beat('overview', 10),
        beat('schools', 30),
        beat('homes', 5, ['H9']),
        beat('outdoor', 16),
        beat('homes', 16),
        beat('commute', 16),
      ]),
      [],
    );
    expect(problems).toEqual([
      'the Homes section is split — its beats must run together',
      'the Overview section runs 10 s — each section needs 15% of the film',
      'beat 3 names H9, which is not a highlight',
    ]);
    expect(storyProblems(parsed(good.slice(0, 6)), [])[0]).toContain('add up to 78 s');
    expect(
      storyProblems(parsed(good), ['Overview → Life → Schools → Homes → Commute'])[0],
    ).toContain("is another city's");
  });
});

describe('buildCityStoryPrompt', () => {
  it("lists the orders and openings other cities' films use", () => {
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
    });
    expect(prompt).toContain('Overview → Life → Schools → Homes → Commute   (Suwanee)');
    expect(prompt).toContain('Suwanee: Most suburbs just spread.');
    expect(prompt).toContain('90 to 100 seconds');
  });
});
