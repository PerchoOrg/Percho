import { describe, expect, it } from 'vitest';
import {
  areaJobs,
  areaSeries,
  askWorkFigures,
  employersIn,
  employersPrompt,
  largestEmployers,
  readAreaWork,
  readCityWork,
  residentsWork,
  workFiguresIn,
  workFiguresPrompt,
} from './work';

const survey = (fields: Record<string, number>, home: number, workers: number) => ({
  C24050: { estimate: { C24050001: 1000, ...fields } },
  B08301: { estimate: { B08301001: workers, B08301021: home } },
});

describe('residentsWork', () => {
  const city = survey({ C24050010: 259, C24050011: 176, C24050009: 133, C24050006: 70 }, 367, 1000);
  const state = survey({ C24050011: 210 }, 159, 1000);

  it('names the three largest fields and the share at home beside the state', () => {
    expect(residentsWork(city, state, 'Georgia', '2020-2024')).toEqual({
      home: 36.7,
      stateHome: 15.9,
      against: 'Georgia',
      fields: [
        { name: 'Professional & business', pct: 25.9 },
        { name: 'Education & health care', pct: 17.6 },
        { name: 'Finance & real estate', pct: 13.3 },
      ],
      source: 'U.S. Census Bureau, ACS 2020–2024',
    });
  });

  it('is nothing for a place with no workers counted', () => {
    expect(residentsWork({}, state, 'Georgia', '2020-2024')).toBeNull();
  });
});

describe('areaSeries', () => {
  it('builds the Bureau’s ids from the state and the area’s code', () => {
    const s = areaSeries({ state: 'GA', cbsa_code: '12060' });
    expect(s?.total).toBe('SMU13120600000000001');
    expect(s?.unemployment).toBe('LAUMT131206000000003');
    expect(s?.sectors.find((x) => x.name === 'Government')?.id).toBe('SMU13120609000000001');
  });

  it('is nothing without a code', () => {
    expect(areaSeries({ state: 'GA', cbsa_code: null })).toBeNull();
    expect(areaSeries({ state: 'ZZ', cbsa_code: '12060' })).toBeNull();
  });
});

describe('areaJobs', () => {
  const series = areaSeries({ state: 'GA', cbsa_code: '12060' });
  if (!series) throw new Error('no series');
  const point = (year: string, period: string, value: string) => ({
    year,
    period,
    periodName: period === 'M11' ? 'November' : 'Annual',
    value,
  });
  const answer = {
    Results: {
      series: [
        {
          seriesID: series.total,
          data: [
            point('2026', 'M11', '3137.6'),
            point('2025', 'M13', '3100.0'),
            point('2025', 'M11', '3131.7'),
          ],
        },
        { seriesID: 'SMU13120604000000001', data: [point('2026', 'M11', '663.8')] },
        { seriesID: 'SMU13120606000000001', data: [point('2026', 'M11', '571.0')] },
        { seriesID: series.unemployment, data: [point('2026', 'M11', '3.6')] },
      ],
    },
  };

  it('reads the newest month, the year’s change and the fields, largest first', () => {
    expect(areaJobs(answer, series)).toEqual({
      jobs: 3137600,
      change: 0.2,
      unemployment: 3.6,
      month: 'November 2026',
      fields: [
        { name: 'Trade, transport & utilities', jobs: 663800 },
        { name: 'Professional & business', jobs: 571000 },
      ],
      source: 'U.S. Bureau of Labor Statistics',
    });
  });

  it('is nothing without the total', () => {
    expect(areaJobs({ Results: { series: [] } }, series)).toBeNull();
  });
});

describe('workFiguresIn', () => {
  const facts = [
    {
      line: '10 employers account for 16,307 jobs',
      why: 'In 2025, Morgan Stanley employed 2,500 people, Equifax 2,100, Jackson Healthcare 2,000 and Fiserv 1,907.',
    },
    {
      line: 'Two job hubs sit along the north side',
      why: 'Cumberland and Perimeter Center sit along I-285.',
    },
  ];

  it('keeps what the facts hold, largest first', () => {
    const text = `{"jobs":null,"employers":{"year":2025,"rows":[{"name":"Equifax","people":2100},{"name":"Morgan Stanley","people":2500}]},"centres":["Perimeter Center","Cumberland"]}`;
    expect(workFiguresIn(text, facts)).toEqual({
      employers: {
        rows: [
          { name: 'Morgan Stanley', people: 2500 },
          { name: 'Equifax', people: 2100 },
        ],
        year: 2025,
      },
      centres: ['Perimeter Center', 'Cumberland'],
    });
  });

  it('drops a count the facts do not write and a centre they do not name', () => {
    const text = `{"jobs":{"count":90000,"year":2025},"employers":{"year":null,"rows":[{"name":"Equifax","people":2100},{"name":"Acme","people":4000}]},"centres":["Midtown"]}`;
    // One employer left is no list.
    expect(workFiguresIn(text, facts)).toEqual({});
  });

  it('is nothing for an answer that is not the form', () => {
    expect(workFiguresIn('no', facts)).toEqual({});
    expect(workFiguresIn('{"employers":"many"}', facts)).toEqual({});
  });
});

describe('askWorkFigures', () => {
  it('asks once with the facts and reads the answer against them', async () => {
    const facts = [
      {
        line: 'Bothell has more than 32,000 jobs',
        why: 'In 2022, services led with 15,380 of 32,421 jobs.',
      },
    ];
    const asked: string[] = [];
    const out = await askWorkFigures(
      { name: 'Bothell', state: 'WA', level: 'city' },
      facts,
      async (p) => {
        asked.push(p);
        return '{"jobs":{"count":32421,"year":2022},"employers":{"year":null,"rows":[]},"centres":[]}';
      },
    );
    expect(out).toEqual({ jobs: { count: 32421, year: 2022 } });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('32,421');
  });

  it('asks nothing of a place with no facts', async () => {
    let asked = 0;
    await askWorkFigures({ name: 'X', state: 'GA', level: 'city' }, [], async () => {
      asked += 1;
      return '';
    });
    expect(asked).toBe(0);
  });
});

describe('workFiguresPrompt', () => {
  it('asks an area for its centres and a city for none', () => {
    const fact = [{ line: 'a', why: 'b' }];
    expect(
      workFiguresPrompt({ name: 'Greater Atlanta', state: 'GA', level: 'area' }, fact),
    ).toContain('at most six');
    expect(workFiguresPrompt({ name: 'Senoia', state: 'GA', level: 'city' }, fact)).toContain(
      'always an empty list',
    );
  });
});

describe('reading what is kept', () => {
  it('reads a city’s and leaves out an empty one', () => {
    expect(readCityWork({ work: { jobs: { count: 1608, year: 2023 } } })).toEqual({
      jobs: { count: 1608, year: 2023 },
    });
    expect(readCityWork({ work: {} })).toBeUndefined();
    expect(readCityWork(null)).toBeUndefined();
    expect(
      readCityWork({ work: { employers: { rows: [{ name: 'One', people: 5 }] } } }),
    ).toBeUndefined();
  });

  it('reads an area’s', () => {
    const work = {
      jobs: 10,
      month: 'November 2026',
      fields: [{ name: 'Finance', jobs: 4 }],
      source: 'BLS',
    };
    expect(readAreaWork({ work })).toEqual(work);
    expect(readAreaWork({ card: {} })).toBeUndefined();
  });
});

describe('employersIn', () => {
  it('keeps the ones with a count and a page, the largest first', () => {
    const url = 'https://rockmart-ga.gov/report.pdf';
    expect(
      employersIn({
        year: 2024,
        rows: [
          { name: 'Walmart', people: 300, url },
          { name: 'Meggitt', people: 700, url },
          { name: 'The mill', people: 400, url: 'a newspaper' },
          { name: 'City of Rockmart', people: 0, url },
        ],
      }),
    ).toEqual({
      year: 2024,
      rows: [
        { name: 'Meggitt', people: 700 },
        { name: 'Walmart', people: 300 },
      ],
    });
  });

  it('is nothing with fewer than two', () => {
    expect(employersIn({ rows: [{ name: 'Walmart', people: 300, url: 'https://x.co' }] })).toBe(
      undefined,
    );
    expect(employersIn(null)).toBe(undefined);
  });
});

describe('largestEmployers', () => {
  const list = (...people: number[]) => ({
    year: 2025,
    rows: people.map((n, i) => ({ name: `Firm ${i}`, people: n })),
  });

  it('is nothing where the first is too small to be the largest of so many jobs', () => {
    expect(largestEmployers(list(147, 75, 24), 14298)).toBe(undefined);
    expect(largestEmployers(list(500, 320), 19862)).toEqual(list(500, 320));
  });

  it('leaves out a handful of people, and the list with it where one is left', () => {
    expect(largestEmployers(list(68, 15, 10, 3, 1), 761)).toEqual(list(68, 15, 10));
    expect(largestEmployers(list(65, 5), 304)).toBe(undefined);
  });

  it('stands as it is where the jobs are not counted', () => {
    expect(largestEmployers(list(147, 75), undefined)).toEqual(list(147, 75));
    expect(largestEmployers(undefined, 4000)).toBe(undefined);
  });
});

describe('employersPrompt', () => {
  it('says how many the largest has at the least, where the jobs are counted', () => {
    expect(employersPrompt({ name: 'Ellenwood', state: 'GA', jobs: 14298 })).toContain(
      '14,298 people work in Ellenwood',
    );
    expect(employersPrompt({ name: 'Ellenwood', state: 'GA', jobs: 14298 })).toContain(
      'the largest employer has 286 people or more',
    );
    expect(employersPrompt({ name: 'Woolsey', state: 'GA', jobs: 23 })).toBe(
      employersPrompt({ name: 'Woolsey', state: 'GA' }),
    );
  });
});
