import type { CityDetailDTO } from '@percho/shared/city';
import type { CommunityProfile } from '@percho/shared/community-profile';
import { describe, expect, it } from 'vitest';
import { appSays, areaLines, aroundLines, cityLines, communityLines } from './lines';

const city = {
  name: 'Suwanee',
  rankings: [{ rank: '#1', title: 'Best Places to Live', scope: 'in Georgia', source: {} }],
  history: [{ year: '1949', short: 'City incorporation', text: 'Suwanee became a city.' }],
  planning: [{ title: '2040 plan', text: 'Most new building\n is infill.' }],
  stats: [{ label: 'Median rent', value: '$1,900', note: 'a month · ACS 2020–2024' }],
  compare: { rows: [{ label: 'Median household income · county', takeaway: '1.2× the state' }] },
  gettingAround: [{ label: 'Buckhead · 31 mi', value: "the city's roads out" }],
  education: {
    measure: 'Graduate in 4 years · class of 2026',
    rows: [{ label: 'North Gwinnett HS' }, { label: 'Gwinnett district' }],
    note: 'One district.',
    schools: [],
  },
  growth: { takeaway: '+13% from 2010 to 2020' },
  tourSegments: [{ name: 'Town Center Park' }],
} as unknown as CityDetailDTO;

describe('the lines a page draws', () => {
  it('lists a city’s free text, two facts on one line apart', () => {
    const lines = cityLines(city);
    expect(lines).toContain('Best Places to Live');
    expect(lines).toContain('Suwanee became a city.');
    expect(lines).toContain('Most new building is infill.');
    expect(lines).toContain('class of 2026');
    expect(lines).toContain('Median household income');
    expect(lines).toContain('county');
  });

  it('lists a city’s facts: each line and the sentence under it', () => {
    const lines = cityLines({
      ...city,
      facts: {
        good: [
          {
            line: 'Catch the train on the square',
            why: 'The station is on the Blue Line.',
            source: 'https://itsmarta.com',
          },
        ],
        watch: [],
      },
    });
    expect(lines).toContain('Catch the train on the square');
    expect(lines).toContain('The station is on the Blue Line.');
  });

  it('lists a metro area’s facts, and its parts with what each is known for', () => {
    const fact = (line: string, why: string) => ({ line, why, source: 'https://itsmarta.com' });
    expect(
      areaLines({
        facts: [
          { topic: 'sides', good: [fact('A ring road splits it', 'Locals say ITP.')], watch: [] },
          { topic: 'costs', good: [], watch: [fact('Fulton taxes more', 'By the county’s rate.')] },
        ],
        parts: [
          {
            name: 'North, along GA-400',
            knownFor: 'Office campuses.',
            cities: [{ name: 'Roswell', slug: 'roswell-ga' }],
          },
        ],
      }),
    ).toEqual([
      'A ring road splits it',
      'Locals say ITP.',
      'Fulton taxes more',
      'By the county’s rate.',
      'North, along GA-400',
      'Office campuses.',
    ]);
  });

  it('lists a row of graduation rates that says more than a name', () => {
    expect(cityLines(city)).toContain('Gwinnett district');
    expect(cityLines(city)).not.toContain('North Gwinnett HS');
  });

  it('lists no name', () => {
    expect(cityLines(city)).not.toContain('Suwanee');
    expect(cityLines(city)).not.toContain('Town Center Park');
  });

  it('lists a community’s events and dues, and nothing for a bare profile', () => {
    const profile = {
      events: [
        { date: '2026-12-04', title: 'Lights on the Loop', where: 'Alpha Loop · nightly, free' },
      ],
    } as unknown as CommunityProfile;
    expect(communityLines(profile)).toEqual(['Lights on the Loop', 'Alpha Loop', 'nightly, free']);
    expect(communityLines({} as CommunityProfile)).toEqual([]);
  });

  it('lists a community’s facts: each line and the sentence under it', () => {
    const profile = {
      facts: {
        good: [
          {
            line: 'Private 200-acre lake',
            why: 'Homeowners can sail, kayak and fish on the lake.',
            source: 'https://example-hoa.org/lake',
          },
        ],
        watch: [
          {
            line: 'Pool is a private club',
            why: 'The pool needs a separate membership.',
            source: 'material',
          },
        ],
      },
    } as unknown as CommunityProfile;
    expect(communityLines(profile)).toEqual([
      'Private 200-acre lake',
      'Homeowners can sail, kayak and fish on the lake.',
      'Pool is a private club',
      'The pool needs a separate membership.',
    ]);
  });

  it('lists what a place around it is, not what it is called', () => {
    expect(
      aroundLines({ kinds: [{ places: [{ type: 'Park', summary: 'A park with a lake.' }, {}] }] }),
    ).toEqual(['Park', 'A park with a lake.']);
  });
});

describe('appSays', () => {
  it('is a line of the app’s own, with a name or a figure in it', () => {
    expect(appSays('Library')).toBe(true);
    expect(appSays('Explore The Shops of Dunwoody')).toBe(true);
    expect(appSays('+15% from 2010 to 2020')).toBe(true);
  });

  it('is not a sentence a pattern took for a name, nor one nobody knows', () => {
    expect(appSays('Explore the wetland on boardwalks and gravel trails.')).toBe(false);
    expect(appSays('Borrow books or reserve a room for a meeting.')).toBe(false);
  });
});
