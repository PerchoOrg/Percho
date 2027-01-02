import type { AreaDetailDTO } from '@percho/shared/area';
import type { CityDetailDTO } from '@percho/shared/city';
import { describe, expect, it } from 'vitest';
import { PAGE_STEPS, areaBlanks, cityBlanks, owedSteps, pageRecord } from './page-parts';

const names = (steps: readonly { name: string }[]) => steps.map((s) => s.name);

describe('owedSteps', () => {
  it('is every step, in order, of a place nothing was made for', () => {
    expect(names(owedSteps('city', null, '2027-01-02'))).toEqual(names(PAGE_STEPS.city));
    expect(names(owedSteps('area', { card: {} }, '2027-01-02'))).toEqual([
      'figures',
      'costs',
      'crime',
      'parts',
      'facts',
      'work',
    ]);
  });

  it('is not a step that ended well, blank or not', () => {
    const page = {
      steps: { schools: '2027-01-02', hazards: '2027-01-02', basics: '2027-01-02' },
      blank: ['crime'],
    };
    expect(names(owedSteps('city', { page }, '2028-01-02'))).toEqual(['facts', 'work']);
  });

  it('is a step again once its figures have moved', () => {
    const page = {
      steps: {
        figures: '2027-01-02',
        costs: '2027-01-02',
        crime: '2027-01-02',
        parts: '2027-01-02',
        facts: '2027-01-02',
        work: '2027-01-02',
      },
    };
    expect(owedSteps('area', { page }, '2027-01-31')).toEqual([]);
    expect(names(owedSteps('area', { page }, '2027-02-01'))).toEqual(['figures']);
  });

  it('asks the jobs of an area after its Facts, which name the job centres', () => {
    for (const level of ['city', 'area'] as const) {
      const order = names(PAGE_STEPS[level]);
      expect(order.indexOf('facts')).toBeLessThan(order.indexOf('work'));
    }
  });
});

describe('pageRecord', () => {
  it('is nothing done where the row says something else', () => {
    expect(pageRecord({ page: 'yes' })).toEqual({ steps: {} });
    expect(pageRecord(undefined)).toEqual({ steps: {} });
  });
});

describe('what a finished page has nothing for', () => {
  it("names a city's empty sections", () => {
    const bare = { stats: [], tourSegments: [] } as unknown as CityDetailDTO;
    expect(cityBlanks(bare)).toContain('crime');
    expect(cityBlanks(bare)).toContain('people');
    const some = {
      ...bare,
      stats: [{ label: 'People in its ZIP codes', value: '8,100' }],
      everyday: [{ kind: 'grocery', places: [] }],
    } as unknown as CityDetailDTO;
    expect(cityBlanks(some)).not.toContain('people');
    expect(cityBlanks(some)).not.toContain('places near by');
  });

  it("names an area's", () => {
    const area = {
      figures: [{ label: 'Median price', value: '$402K', source: 'Zillow' }],
      facts: [],
      parts: [],
    } as unknown as AreaDetailDTO;
    expect(areaBlanks(area)).not.toContain('median price');
    expect(areaBlanks(area)).toEqual(expect.arrayContaining(['commute', 'where to live', 'jobs']));
  });
});
