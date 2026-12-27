import { describe, expect, it } from 'vitest';
import { widerAnswerOf } from './wider-research';

const lines = (a: ReturnType<typeof widerAnswerOf>, key: string) =>
  a.sections.find((s) => s.key === key)?.lines;

describe('a city’s research', () => {
  const answer = {
    narrative_angle: 'A rail town.',
    community_site: 'https://city.gov',
    highlights: [
      {
        name: 'Mill',
        kind: 'landmark',
        fact: 'A mill from 1853.',
        buyer_relevance: 'It is a park now.',
        film_priority: 'hero',
        url: 'https://mill.org',
      },
    ],
    pois: [{ name: 'Mill', bucket: 'civic', why: 'A mill from 1853.', source: '' }],
    context: {
      differentiators: [
        { title: 'Two rivers', fact: 'They meet here.', evidence: [{ url: 'https://river.org' }] },
      ],
      storytelling: { spine: { name: 'The line', why: 'Trains still stop.' }, tone: 'Quiet.' },
      school_context: { districts: ['City Schools'], public_high_schools_serving_city: null },
    },
  };

  it('is read into titled lists, each line with its source', () => {
    const a = widerAnswerOf('city', answer);
    expect(a).toMatchObject({ angle: 'A rail town.', sites: ['https://city.gov'] });
    expect(lines(a, 'places')).toEqual([
      {
        name: 'Mill',
        after: 'landmark · hero',
        says: 'A mill from 1853. It is a park now.',
        source: 'https://mill.org',
      },
    ]);
    expect(lines(a, 'apart')).toEqual([
      { name: 'Two rivers', says: 'They meet here.', source: 'https://river.org' },
    ]);
    expect(lines(a, 'story')?.map((l) => l.name)).toEqual(['Spine', 'Tone']);
    expect(lines(a, 'schools')).toEqual([{ name: 'Districts', says: 'City Schools' }]);
  });

  it('leaves out a list with nothing in it', () => {
    expect(widerAnswerOf('city', answer).sections.map((s) => s.key)).toEqual([
      'story',
      'apart',
      'places',
      'schools',
    ]);
  });

  it('takes the places of an answer from before cities had highlights', () => {
    const a = widerAnswerOf('city', {
      pois: [{ name: 'Depot', bucket: 'daily_errands', why: 'The old depot.', approx_miles: 1 }],
    });
    expect(lines(a, 'places')).toEqual([
      { name: 'Depot', after: 'daily errands', says: 'The old depot.', source: '' },
    ]);
  });

  it('is empty for what is no answer', () => {
    expect(widerAnswerOf('city', null)).toEqual({ angle: '', sites: [], sections: [] });
  });
});

describe('a metro area’s research', () => {
  it('is its parts, its figures and its places, each with the chapter it is for', () => {
    const a = widerAnswerOf('area', {
      narrative_angle: 'The river divides it.',
      area: {
        parts: [{ name: 'North', cities: ['Alpharetta', 'Milton'], known_for: 'Offices.' }],
        facts: [
          {
            chapter: 'commute',
            fact: 'The average trip is 32 minutes.',
            figure: '32 min',
            source: 'Census Bureau',
            url: 'https://census.gov',
          },
        ],
        places: [{ name: 'Market', city: 'Atlanta', chapter: 'where', shows: 'Stalls.' }],
      },
    });
    expect(lines(a, 'parts')).toEqual([
      { name: 'North', after: 'Alpharetta, Milton', says: 'Offices.' },
    ]);
    expect(lines(a, 'figures')).toEqual([
      {
        name: 'The average trip is 32 minutes.',
        after: '32 min · Commute',
        says: 'Census Bureau',
        source: 'https://census.gov',
      },
    ]);
    expect(lines(a, 'places')?.[0]?.after).toBe('Atlanta · Where to live');
    expect(widerAnswerOf('area', undefined).sections).toEqual([]);
  });
});
