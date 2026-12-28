/** A city's and a metro area's facts: how they are asked for and worded (phase1307). */
import { describe, expect, it } from 'vitest';
import { NOT_WORTH_A_LINE, PLAIN_FACT_RULES } from './own-lines';
import { checkPrompt, wordFacts } from './plain-facts';
import {
  AREA_FACT_TOPICS,
  FACTS_WORDS,
  areaAnswer,
  buildAreaFactsPrompt,
  buildCityFactsPrompt,
  printedOnCityPage,
  scoresPlaced,
} from './wider-facts';

describe('a city’s ask', () => {
  const prompt = buildCityFactsPrompt({
    name: 'Milltown',
    state: 'GA',
    county: 'Mill County',
    website: 'https://milltown.example',
    printed: {
      rankings: ['#3 Best Places to Live in Georgia'],
      history: ['1857 The mill opens'],
      planning: ['A new town green'],
    },
  });

  it('names the city, its county once and its site', () => {
    expect(prompt).toContain(
      'City: Milltown, GA (Mill County)\nIts website: https://milltown.example',
    );
  });

  it('is told what the page prints already, so that none of it comes back as a fact', () => {
    expect(prompt).toContain('- Its rankings: #3 Best Places to Live in Georgia');
    expect(prompt).toContain('- Its history: 1857 The mill opens');
    expect(prompt).toContain('- Planned or being built: A new town green');
    expect(buildCityFactsPrompt({ name: 'Milltown', state: null })).not.toContain('- Its rankings');
  });

  it('asks nine questions against the cities beside it, eight a side, with the schools and the work among them', () => {
    expect(prompt.match(/^\d\. [A-Z]{4}/gm)?.length).toBe(9);
    expect(prompt).toContain('FIRST, THE CITIES BESIDE IT');
    expect(prompt).toContain('up to 8 a mover is glad of');
    expect(prompt).toContain('8. WHAT ARE THE SCHOOLS LIKE, IN FIGURES AND IN HOW THEY WORK?');
    expect(prompt).toContain('9. WHERE IS THE WORK?');
    expect(prompt).toContain('a school figure (question 8) and at least two facts\nof work');
    expect(prompt).toContain('{"beside":["",""],"good":[{"line":"","why":"","source":');
  });

  it('writes no crime and no word for how good a school is, and never which part goes to which school', () => {
    expect(prompt).toMatch(
      /Who lives there; how safe it is; crime: the page has the official count/,
    );
    expect(prompt).toMatch(/never a\s+word of yours for how good a school is/);
    expect(prompt).toMatch(/Never which part of the city goes to\s+which school/);
    expect(prompt).toMatch(/never one subdivision/);
  });

  it('writes the three things every city has only with what sets this one apart, no figure over five years old, and a score with its two numbers', () => {
    expect(prompt).toMatch(/Three things are so of nearly every city here/);
    expect(prompt).toContain('A count or a share more than five years old is not written.');
    expect(prompt).toContain('"score":{"here":1181,"state":1029}');
    expect(prompt).toMatch(/The numbers decide which list it goes\s+under, not you/);
  });
});

describe('scoresPlaced', () => {
  const fact = (line: string, score?: { here: number; state: number | null }) => ({
    line,
    why: 'It says so.',
    source: 'https://milltown.example',
    ...(score ? { score } : {}),
  });

  it('puts a score under the state’s figure with the trade-offs and one at or over it with the good, in the place it had', () => {
    const placed = scoresPlaced({
      beside: ['Oldtown'],
      good: [fact('A'), fact('Mill High averaged 948', { here: 948, state: 1029 }), fact('B')],
      watch: [fact('C'), fact('D'), fact('Town High averaged 1,181', { here: 1181, state: 1029 })],
    });
    expect(placed.good.map((f) => (f as { line: string }).line)).toEqual([
      'A',
      'B',
      'Town High averaged 1,181',
    ]);
    expect(placed.watch.map((f) => (f as { line: string }).line)).toEqual([
      'C',
      'Mill High averaged 948',
      'D',
    ]);
    expect(placed.beside).toEqual(['Oldtown']);
  });

  it('takes a score with no state figure beside it as good to know, and leaves every other fact where the ask put it', () => {
    const placed = scoresPlaced({
      good: [fact('A')],
      watch: [fact('52% read at grade level', { here: 52, state: null }), fact('C')],
    });
    expect(placed.good.map((f) => (f as { line: string }).line)).toEqual([
      '52% read at grade level',
      'A',
    ]);
    expect(placed.watch.map((f) => (f as { line: string }).line)).toEqual(['C']);
    expect(scoresPlaced({})).toEqual({ good: [], watch: [] });
  });
});

describe('a metro area’s ask', () => {
  const prompt = buildAreaFactsPrompt({
    name: 'Greater Milltown',
    coreCity: 'Milltown',
    state: 'GA',
    censusName: 'Milltown-Oldtown, GA-AL',
    states: ['GA', 'AL'],
    counties: 12,
  });

  it('says which area it is, by the Census Bureau’s name and its reach', () => {
    expect(prompt).toContain(
      'Area: Greater Milltown (Milltown, GA); the Census Bureau\'s "Milltown-Oldtown, GA-AL" metropolitan area, 12 counties; it reaches into AL',
    );
    expect(buildAreaFactsPrompt({ name: 'Greater Milltown', state: null })).toContain(
      'Area: Greater Milltown\n',
    );
  });

  it('asks for the two things a mover decides, by one test', () => {
    expect(prompt).toContain('whether to move to Greater Milltown');
    expect(prompt).toContain('which side of it to live on');
    for (const changes of ['"move"', '"budget"', '"where"']) expect(prompt).toContain(changes);
    expect(prompt).toContain('could change none of the three is not written');
  });

  it('has eight groups, every one answered, weather among them and the sides weighing most', () => {
    for (const topic of AREA_FACT_TOPICS) expect(prompt).toContain(`"${topic}" — `);
    expect(prompt).toContain('every group is answered');
    expect(prompt).toContain('weather may\nhave five');
    expect(prompt).toContain('This group matters most');
    expect(prompt).toContain(`"topic" is one of: ${AREA_FACT_TOPICS.join(', ')}.`);
  });

  it('does not leave out what everyone there knows, and puts a plain fact under Good to know', () => {
    expect(prompt).toContain('Never\nleave a thing out because it is well known here');
    expect(prompt).toContain('A plain fact that is neither');
  });

  it('leaves a county’s home figures to the Census, a district’s results to its city, and says no crime', () => {
    expect(prompt).toContain('those figures are not written here');
    expect(prompt).toContain("A district's own results are on its city's page");
    expect(prompt).toContain('How safe it is; crime.');
    expect(prompt).toContain('never a rent');
  });

  it('names the regional planning commission’s site where Percho has it', () => {
    expect(
      buildAreaFactsPrompt({ name: 'Greater Milltown', state: 'GA', website: 'https://r.example' }),
    ).toContain('Area: Greater Milltown (GA)\nIts regional planning commission: https://r.example');
  });
});

describe('areaAnswer', () => {
  it('reads one list into the two every level keeps, the groups in their order, a fact of no group left out', () => {
    const f = (topic: string, side: string, line: string) => ({ topic, side, line });
    const read = areaAnswer({
      sides: ['North', 'South'],
      facts: [
        f('schools', 'good', 'S'),
        f('weather', 'watch', 'W1'),
        f('sides', 'good', 'N'),
        f('weather', 'good', 'W2'),
        f('traffic', 'good', 'none'),
        f('costs', 'neither', 'C'),
      ],
    });
    expect(read.good.map((x) => x.line)).toEqual(['W2', 'N', 'S']);
    // A side that is not "good" is a trade-off.
    expect(read.watch.map((x) => x.line)).toEqual(['W1', 'C']);
    expect(areaAnswer({})).toEqual({ good: [], watch: [] });
    expect(areaAnswer(null)).toEqual({ good: [], watch: [] });
  });
});

describe('printedOnCityPage', () => {
  it('reads a city’s fundamentals as a few words each, and nothing from what is not a profile', () => {
    expect(
      printedOnCityPage({
        rankings: [
          { rank: '#3', title: 'Best Places to Live', scope: 'in Georgia' },
          'not a ranking',
        ],
        history: [
          { year: '1857', short: 'The mill opens' },
          { year: '1901', text: 'A long sentence of history.' },
        ],
        planning: [
          { title: 'A new town green' },
          { title: 'A new town green' },
          { text: 'no title' },
        ],
      }),
    ).toEqual({
      rankings: ['#3 Best Places to Live in Georgia'],
      history: ['1857 The mill opens', '1901 A long sentence of history.'],
      planning: ['A new town green'],
    });
    expect(printedOnCityPage(null)).toEqual({ rankings: [], history: [], planning: [] });
    expect(printedOnCityPage('a string')).toEqual({ rankings: [], history: [], planning: [] });
  });
});

describe('the plain words, by level', () => {
  it('leaves a community’s rules word for word what they were', () => {
    expect(FACTS_WORDS.community.rules).toBe(PLAIN_FACT_RULES);
    expect(FACTS_WORDS.community.notWorth).toBe(NOT_WORTH_A_LINE);
  });

  it('holds a city’s "true of nearly every" against the cities near it, and an area’s against other metro areas', () => {
    expect(FACTS_WORDS.city.notWorth).toContain('nearly every city near it');
    expect(FACTS_WORDS.area.notWorth).toContain('nearly every large metro area in the country');
    const pair = [
      {
        id: 'f1',
        neighbourhood: 'Milltown',
        source_line: 'a',
        source_why: 'b',
        line: 'c',
        why: 'd',
      },
    ];
    expect(checkPrompt(pair, 'city')).toContain('"city": "Milltown"');
    expect(checkPrompt(pair, 'city')).toContain('When only part of the city is meant');
    expect(checkPrompt(pair, 'area')).toContain('"area": "Milltown"');
    expect(checkPrompt(pair)).toContain('"neighbourhood": "Milltown"');
  });

  it('words a city’s pool where a subdivision’s would be the usual amenity', async () => {
    const pool = {
      side: 'good' as const,
      place: 0,
      line: 'Residents swim at city pools for less',
      why: 'The city charges residents half the visitor rate.',
      source: 'https://milltown.example/parks',
    };
    const ask = async (prompt: string) =>
      /hold each rewrite/i.test(prompt)
        ? '{"facts":[{"id":"f1","verdict":"ok"}]}'
        : '{"facts":[{"id":"f1","side":"good","line":"City pools cost residents less","why":"Half the visitor rate."}]}';
    const asCity = await wordFacts(
      [{ id: 'f1', neighbourhood: 'Milltown', fact: pool }],
      ask,
      'city',
    );
    expect(asCity.get('f1')).toMatchObject({
      plain_line: 'City pools cost residents less',
      left_out: null,
    });
    const asCommunity = await wordFacts([{ id: 'f1', neighbourhood: 'Mill Run', fact: pool }], ask);
    expect(asCommunity.get('f1')).toMatchObject({ plain_line: null, left_out: 'rule' });
  });
});
