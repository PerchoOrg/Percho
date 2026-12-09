import { describe, expect, it } from 'vitest';
import {
  censusBlocks,
  isCurrent,
  locationNote,
  pageText,
  supportedBy,
  takeaway,
  withoutRefused,
} from './auto-profile';
import { placeFigures } from './census';

// Roswell, GA and Georgia from the services on 2026-12-09.
const place = {
  population: 92621,
  medianIncome: 128654,
  medianHomeValue: 567100,
  medianRent: 1810,
  ownerPct: 71.89,
  bachelorsPct: 66.01,
  commuteMin: 26.9,
};
const state = {
  population: 10940407,
  medianIncome: 77353,
  medianHomeValue: 303300,
  medianRent: 1393,
  ownerPct: 65.69,
  bachelorsPct: 34.95,
  commuteMin: 28.28,
};
const roswell = {
  geoid: '1367284',
  acs: 'ACS 2020–2024',
  acsYear: '2024',
  pop2010: 88346,
  pop2020: 92833,
  city: place,
  state,
  stateName: 'Georgia',
};

describe('censusBlocks', () => {
  const b = censusBlocks(roswell);
  it('prints the figures and their ratio to the state', () => {
    expect(b.compare.rows[0]).toMatchObject({
      label: 'Median household income',
      city: { display: '$128,654' },
      state: { display: '$77,353' },
      takeaway: '1.7× the state',
    });
    expect(b.compare.rows[1]?.city.display).toBe('66.0%');
    expect(b.stats[0]).toEqual({ label: 'Population', value: '92,833', note: '2020 census' });
    expect(b.growth.takeaway).toBe('+5% from 2010 to 2020');
  });
  it("says so when a figure is the state's own", () => {
    expect(takeaway(101, 100)).toBe("about the state's");
  });
});

describe('placeFigures', () => {
  it('is null when a table is missing', () => {
    expect(placeFigures({ B01003: { estimate: { B01003001: 100 } } })).toBeNull();
  });
});

describe('locationNote', () => {
  it('measures from downtown to the city', () => {
    expect(
      locationNote(
        { lat: 34.0232, lng: -84.3616 },
        { lat: 33.749, lng: -84.388, name: 'downtown Atlanta' },
      ),
    ).toBe('19 mi north of downtown Atlanta');
  });
});

describe('supportedBy', () => {
  const page = pageText(
    '<html><style>p{}</style><p>Johns Creek was named the No. 1 Best Place to Live in Georgia by U.S. News &amp; World Report for 2026-27, and fifth in the nation.</p></html>',
  );
  it('keeps a fact the page states', () => {
    expect(
      supportedBy(page, 'named the No. 1 Best Place to Live in Georgia by U.S. News', ['1']),
    ).toBe(true);
  });
  it('drops one it does not', () => {
    expect(supportedBy(page, 'ranked the safest city in America by SafeWise', [])).toBe(false);
    expect(supportedBy(page, 'named the Best Place to Live in Georgia', ['3'])).toBe(false);
    expect(supportedBy(page, 'Georgia', [])).toBe(false);
  });
});

describe('isCurrent', () => {
  const now = new Date('2026-12-09T00:00:00Z');
  it('keeps this year and last, drops older', () => {
    expect(isCurrent('2026–27', now)).toBe(true);
    expect(isCurrent('2025', now)).toBe(true);
    expect(isCurrent('2024', now)).toBe(false);
    expect(isCurrent(undefined, now)).toBe(false);
  });
});

describe('withoutRefused', () => {
  it('drops the refused item and keeps the rest', () => {
    const { draft, dropped, problems } = withoutRefused(
      {
        history: [{ text: 'a' }, { text: 'too long' }],
        education: { schools: [{ rank: 'x' }] },
        tagline: '',
      },
      [
        { path: ['history', 1, 'text'], message: 'too long' },
        { path: ['education', 'schools', 0, 'rank'], message: 'short' },
        { path: ['tagline'], message: 'empty' },
      ],
    );
    expect(draft.history).toEqual([{ text: 'a' }]);
    expect(draft.education.schools).toEqual([]);
    expect(dropped).toHaveLength(2);
    expect(problems).toEqual(['tagline: empty']);
  });
});
