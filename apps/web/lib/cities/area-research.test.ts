import { describe, expect, it } from 'vitest';
import {
  AREA_MAX_DISTRICTS,
  AREA_MIN_PLACES,
  areaResearchGap,
  buildAreaResearchCheckPrompt,
  buildAreaResearchPrompt,
  checkedAreaResearch,
  isAreaUnit,
  notASource,
  parseAreaResearch,
  schoolFacts,
} from './area-research';
import { AREA_FILM_CHAPTERS, sectionOf, sectionOrder, shortSections } from './chapters';

describe('an area', () => {
  it('is a row whose geo unit says so', () => {
    expect(isAreaUnit('area:greater-atlanta-ga')).toBe(true);
    expect(isAreaUnit('city:atlanta-ga')).toBe(false);
    expect(isAreaUnit(null)).toBe(false);
  });

  it('has five sections of its own, and shares none but the commute with a city', () => {
    expect(AREA_FILM_CHAPTERS).toEqual(['where', 'budget', 'commute', 'costs', 'living']);
    expect(AREA_FILM_CHAPTERS.map((c) => sectionOf(c)?.label)).toEqual([
      'Where to live',
      'Budget',
      'Commute',
      'Costs',
      'Life',
    ]);
    // A city's chapters still file where they did.
    expect(sectionOf('overview')?.label).toBe('Overview');
    expect(sectionOf('daily')?.label).toBe('Life');
  });

  it('is told in its sections, each long enough for its name on the bar', () => {
    const lines = [
      'where',
      'where',
      'where',
      'budget',
      'budget',
      'commute',
      'commute',
      'costs',
      'costs',
      'living',
      'living',
    ];
    expect(sectionOrder(lines.map((chapter) => ({ chapter })))).toEqual([
      'Where to live',
      'Budget',
      'Commute',
      'Costs',
      'Life',
    ]);
    expect(shortSections(lines.map((chapter) => ({ chapter, seconds: 9 })))).toEqual([]);
  });
});

describe('an area research prompt', () => {
  const prompt = buildAreaResearchPrompt({ name: 'Greater Seattle', state: 'WA' });

  it('names the area and asks chapter by chapter', () => {
    expect(prompt).toContain('Greater Seattle metropolitan area (WA)');
    for (const chapter of AREA_FILM_CHAPTERS) expect(prompt).toContain(`${chapter} — `);
    expect(prompt).not.toMatch(/\{\{/);
  });

  it('says which area it is by the Census Bureau’s count, where its row has one', () => {
    expect(prompt).not.toContain('Census Bureau\'s "');
    const counted = buildAreaResearchPrompt({
      name: 'Greater Atlanta',
      state: 'GA',
      censusName: 'Atlanta-Sandy Springs-Roswell, GA',
      counties: 29,
    });
    expect(counted).toContain(
      'The area is the Census Bureau\'s "Atlanta-Sandy Springs-Roswell, GA" metropolitan area, 29 counties: a figure given for the whole area is a figure for that',
    );
    expect(counted).not.toMatch(/\{\{/);
  });

  it('asks for the yearly home tax in dollars, not a rate', () => {
    expect(prompt).toContain('in a year, in dollars, in each main county');
    expect(prompt).toContain("a county's rate alone is not that");
  });

  it('never asks who lives there or whether it is safe', () => {
    expect(prompt).toContain('Never say who lives in a place');
    expect(prompt).toContain('nothing about crime or safety');
  });

  it('asks for the parts first, each with what a mover weighs side against side', () => {
    expect(prompt).toContain("FIRST, THE PARTS OF THE AREA — the film's spine");
    for (const asked of [
      'the four to eight cities that stand for it',
      'what homes cost there',
      'its job centres',
      'what rail or rapid transit reaches it',
      'how many miles by road',
      'the public school district or districts',
    ])
      expect(prompt).toContain(asked);
    // A part needs no figure of its own: that rule had brought a park's acres.
    expect(prompt).toContain('A part of the area needs no fact of its own');
    expect(prompt.indexOf('FIRST, THE PARTS')).toBeLessThan(prompt.indexOf('THE FIVE CHAPTERS'));
  });

  it('asks for the schools as how they are run and one measure of the state’s, never a publisher’s grade', () => {
    expect(prompt).toContain('ONE same measure that the state');
    expect(prompt).toContain('twelve at most');
    expect(prompt).toContain('not Niche, GreatSchools or U.S. News');
    expect(prompt).toContain('never which address attends which school');
    expect(prompt).toContain('"schools": {');
  });

  it('puts the work first in the commute chapter, and the weather first in Life', () => {
    expect(prompt).toContain(
      '3. commute — WORK AND THE COMMUTE. First the work, in at least four facts',
    );
    expect(prompt).toContain('the five or six largest employers by name');
    expect(prompt).toContain(
      '5. living — LIFE. First what a year here is like to live through, in at least five facts',
    );
    expect(prompt).toContain("never one month's or one day's reading");
  });

  it('holds its sources: no single home, no site that scores places, no copy of the Census', () => {
    expect(prompt).toContain('Never a listing or a recorded sale on a portal');
    expect(prompt).toContain('Never a site that scores places by itself');
    expect(prompt).toContain("never to another site's copy of it");
    expect(prompt).toContain('Name 45 to 52');
  });
});

describe('a page that is no source', () => {
  it('is a page for one home, or a site that scores places — not a portal’s data on a city’s values', () => {
    for (const url of [
      'https://www.redfin.com/GA/Conyers/3033-Riviera-Dr-30012/home/12345',
      'https://www.homes.com/property/1-main-st-tacoma-wa/abc/',
      'https://www.zillow.com/homedetails/1-Main-St/123_zpid/',
      'https://www.niche.com/k12/search/best-school-districts/m/atlanta-metro-area/',
      'https://www.greatschools.org/georgia/buford/',
    ])
      expect(notASource(url)).toBe(true);
    for (const url of [
      'https://www.zillow.com/home-values/23429/roswell-ga/',
      'https://www.redfin.com/news/data-center/',
      'https://censusreporter.org/profiles/05000US13121-fulton-county-ga/',
      undefined,
    ])
      expect(notASource(url)).toBe(false);
  });
});

describe('an area research answer', () => {
  const fact = (chapter: string, i: number) => ({
    chapter,
    fact: `Fact ${i} of ${chapter}.`,
    source: 'Census Bureau',
    url: 'https://census.gov/x',
  });
  const place = (i: number, chapter = 'where') => ({
    name: `Place ${i}`,
    city: 'Marietta',
    state: 'GA',
    chapter,
    shows: 'A square.',
  });
  const whole = {
    site: 'https://atlantaregional.org',
    opening: 'Most of it is not Atlanta.',
    parts: [{ name: 'North', cities: ['Roswell', 'Alpharetta'], known_for: 'Offices.' }],
    facts: AREA_FILM_CHAPTERS.flatMap((c) => [fact(c, 1), fact(c, 2), fact(c, 3)]),
    places: Array.from({ length: AREA_MIN_PLACES }, (_, i) => place(i)),
  };

  it('is read as it is', () => {
    const read = parseAreaResearch(whole);
    expect(read.facts).toHaveLength(15);
    expect(read.places).toHaveLength(AREA_MIN_PLACES);
    expect(read.parts[0]?.cities).toEqual(['Roswell', 'Alpharetta']);
    expect(areaResearchGap(read)).toBeNull();
  });

  const figure = (figure: string, over: Record<string, unknown> = {}) => ({
    figure,
    url: 'https://doe.example/table',
    quote: 'q',
    ...over,
  });
  const schools = {
    run: 'Eleven counties have 15 districts.',
    measure: 'SAT average, class of 2025',
    state: figure('1,029'),
    districts: [
      figure('939', { name: 'Atlanta Public Schools', part: 'Intown' }),
      figure('1,178', { name: 'Forsyth County Schools', part: 'North' }),
      figure('1,181', { name: 'City Schools of Decatur', part: 'Intown' }),
    ],
  };

  it('reads what is asked of each part, and nothing a research of before did not give', () => {
    const [part] = parseAreaResearch({
      parts: [
        {
          name: 'North',
          cities: ['Roswell'],
          known_for: 'Offices.',
          homes: '$640K–$700K',
          jobs: ['Perimeter Center', ''],
          rail: 'none',
          miles: 22,
          districts: ['Fulton County Schools'],
        },
      ],
    }).parts;
    expect(part).toEqual({
      name: 'North',
      cities: ['Roswell'],
      known_for: 'Offices.',
      homes: '$640K–$700K',
      jobs: ['Perimeter Center'],
      rail: 'none',
      miles: 22,
      districts: ['Fulton County Schools'],
    });
    const old = parseAreaResearch(whole);
    expect(old.parts[0]).toEqual({
      name: 'North',
      cities: ['Roswell', 'Alpharetta'],
      known_for: 'Offices.',
    });
    expect(old).not.toHaveProperty('schools');
  });

  it('reads the schools, a district without a figure or on a scoring site left out, twelve at most', () => {
    const read = parseAreaResearch({
      schools: {
        ...schools,
        districts: [
          ...schools.districts,
          { name: 'No figure' },
          figure('A+', { name: 'Graded', url: 'https://www.niche.com/k12/d/x/' }),
          ...Array.from({ length: 20 }, (_, i) => figure(`${900 + i}`, { name: `D${i}` })),
        ],
      },
    }).schools;
    expect(read?.run).toBe('Eleven counties have 15 districts.');
    expect(read?.state?.figure).toBe('1,029');
    expect(read?.districts).toHaveLength(AREA_MAX_DISTRICTS);
    expect(read?.districts.map((d) => d.name)).not.toContain('Graded');
    expect(read?.districts.map((d) => d.name)).not.toContain('No figure');
  });

  it('leaves out a fact that rests on a page for one home', () => {
    const read = parseAreaResearch({
      facts: [
        { ...fact('budget', 1), url: 'https://www.homes.com/property/1-main-st/abc/' },
        fact('budget', 2),
      ],
    });
    expect(read.facts.map((f) => f.fact)).toEqual(['Fact 2 of budget.']);
  });

  it('gives a script the schools as facts of "where": how they are run, the state’s figure, the districts highest first', () => {
    const facts = schoolFacts(parseAreaResearch({ schools }).schools);
    expect(facts.every((f) => f.chapter === 'where')).toBe(true);
    expect(facts.map((f) => f.fact)).toEqual([
      'Eleven counties have 15 districts.',
      'The state as a whole: 1,029 (SAT average, class of 2025).',
      'City Schools of Decatur (Intown): 1,181 (SAT average, class of 2025).',
      'Forsyth County Schools (North): 1,178 (SAT average, class of 2025).',
      'Atlanta Public Schools (Intown): 939 (SAT average, class of 2025).',
    ]);
    expect(facts[2]?.figure).toBe('1,181');
    expect(schoolFacts(undefined)).toEqual([]);
  });

  describe('held against its pages', () => {
    const research = parseAreaResearch({
      schools,
      facts: [{ ...fact('budget', 1), figure: '$470K' }, fact('budget', 2), fact('costs', 1)],
    });
    const answer = (...facts: object[]) => JSON.stringify({ facts });

    it('shows the check every fact and every school figure with its page, and names what is no source', () => {
      const prompt = buildAreaResearchCheckPrompt(
        { name: 'Greater Atlanta', state: 'GA' },
        research,
      );
      expect(prompt).toContain('about Greater Atlanta, a metropolitan area in GA, is to be said');
      for (const id of ['"f1"', '"f3"', '"s0"', '"s3"']) expect(prompt).toContain(`"id": ${id}`);
      expect(prompt).toContain('City Schools of Decatur: SAT average, class of 2025 was 1,181.');
      expect(prompt).toContain('a page for one home');
      // Tried without this, the check dropped every Zillow value of an area as "a brokerage's".
      expect(prompt).toContain(
        "Zillow's and Redfin's own data on a city's home values are sources",
      );
    });

    it('drops what its page does not say, takes a page’s own figure, and leaves the rest', () => {
      const held = checkedAreaResearch(
        research,
        answer(
          {
            id: 'f1',
            verdict: 'fix',
            fact: 'Tacoma is at $475,000.',
            figure: '$475K',
            wrong: 'a month on',
          },
          { id: 'f2', verdict: 'drop', wrong: 'the page does not say it' },
          { id: 'f3', verdict: 'closed' },
          { id: 's0', verdict: 'ok' },
          { id: 's1', verdict: 'drop', wrong: 'another district' },
          { id: 's2', verdict: 'fix', figure: '1,180' },
        ),
      );
      expect(held.research.facts.map((f) => [f.fact, f.figure])).toEqual([
        ['Tacoma is at $475,000.', '$475K'],
        ['Fact 1 of costs.', undefined],
      ]);
      expect(held.research.schools?.districts.map((d) => [d.name, d.figure])).toEqual([
        ['Forsyth County Schools', '1,180'],
        ['City Schools of Decatur', '1,181'],
      ]);
      expect(held.research.schools?.state?.figure).toBe('1,029');
      expect([held.fixed, held.dropped, held.closed]).toEqual([2, 2, 1]);
    });

    it('is not kept unchecked: an answer with no verdict throws', () => {
      expect(() => checkedAreaResearch(research, 'I could not open anything.')).toThrow(
        /gave no verdict/,
      );
    });
  });

  it('leaves out a fact with no source, a place with no city, and a place named twice', () => {
    const read = parseAreaResearch({
      facts: [
        { chapter: 'budget', fact: 'Homes cost money.' },
        fact('schools', 1),
        fact('costs', 1),
      ],
      places: [place(1), place(1), { ...place(2), city: '' }, { ...place(3), chapter: 'history' }],
    });
    expect(read.facts.map((f) => f.chapter)).toEqual(['costs']);
    expect(read.places.map((p) => p.name)).toEqual(['Place 1']);
  });

  it('with too few places or a chapter short of facts cannot make a film', () => {
    expect(
      areaResearchGap(parseAreaResearch({ ...whole, places: whole.places.slice(0, 5) })),
    ).toMatch(/only 5 place/);
    expect(
      areaResearchGap(
        parseAreaResearch({ ...whole, facts: whole.facts.filter((f) => f.chapter !== 'costs') }),
      ),
    ).toMatch(/too few facts for costs/);
  });
});
