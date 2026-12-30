import { describe, expect, it } from 'vitest';
import {
  anchorsAway,
  censusBlocks,
  isCurrent,
  locationNote,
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
  it('prints the open top bracket of a median as one, not as a price', () => {
    const top = censusBlocks({ ...roswell, city: { ...place, medianHomeValue: 2_000_001 } });
    expect(top.compare.rows[2]?.city).toEqual({ value: 2_000_001, display: '$2,000,000+' });
    expect(b.compare.rows[2]?.city.display).toBe('$567,100');
  });
  it("says so when a figure is the state's own", () => {
    expect(takeaway(101, 100)).toBe("about the state's");
  });
});

describe('placeFigures', () => {
  it('is null when a table is missing', () => {
    expect(placeFigures({ B01003: { estimate: { B01003001: 100 } } })).toBeNull();
  });

  // Senoia, GA on 2026-12-30: every figure but the rent, which the bureau
  // prints for no place with so few homes rented.
  const senoia = (rent: number | null, value: number | null = 440800) => ({
    B01003: { estimate: { B01003001: 5589 } },
    B19013: { estimate: { B19013001: 124964 } },
    B25077: { estimate: { B25077001: value } },
    B25064: { estimate: { B25064001: rent } },
    B25003: { estimate: { B25003001: 2009, B25003002: 1700 } },
    B15003: { estimate: { B15003001: 3500, B15003022: 900, B15003023: 400 } },
    B08303: { estimate: { B08303001: 2385 } },
    B08013: { estimate: { B08013001: 73865 } },
  });

  it('stands without a rent, and the profile prints no rent', () => {
    const city = placeFigures(senoia(null));
    expect(city).toMatchObject({ population: 5589, medianRent: null });
    if (!city) return;
    const labels = censusBlocks({ ...roswell, city }).stats.map((s) => s.label);
    expect(labels).toEqual(['Population', 'Homes owner-occupied', 'Average trip to work']);
  });

  it('does not stand without any other figure', () => {
    expect(placeFigures(senoia(1500, null))).toBeNull();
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

describe('anchorsAway', () => {
  const anchors = [
    { name: 'Downtown Atlanta', lat: 33.749, lng: -84.388 },
    { name: 'Hartsfield-Jackson', lat: 33.6407, lng: -84.4277 },
    { name: 'Buckhead', lat: 33.847, lng: -84.362 },
  ];

  it("drops the anchor a city stands on — Atlanta's city hall is downtown", () => {
    expect(anchorsAway({ lat: 33.7486, lng: -84.3909 }, anchors).map((a) => a.name)).toEqual([
      'Hartsfield-Jackson',
      'Buckhead',
    ]);
  });

  it('keeps every anchor for a city out in the metro', () => {
    expect(anchorsAway({ lat: 34.0232, lng: -84.3616 }, anchors)).toHaveLength(3);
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
