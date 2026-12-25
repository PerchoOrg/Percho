import { describe, expect, it } from 'vitest';
import {
  AREA_MIN_PLACES,
  areaResearchGap,
  buildAreaResearchPrompt,
  isAreaUnit,
  parseAreaResearch,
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

  it('never asks who lives there or whether it is safe', () => {
    expect(prompt).toContain('Never say who lives in a place');
    expect(prompt).toContain('nothing about crime or safety');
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
