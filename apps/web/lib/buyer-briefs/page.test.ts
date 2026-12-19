import { pickBriefOf, pickBriefSchema } from '@/lib/zod/buyer-brief';
import { describe, expect, it } from 'vitest';
import { basisWords, briefWords, homeFitsBrief, homeFreshness, homeTags } from './page';

const brief = pickBriefSchema.parse({
  price: { min: 650_000, max: 850_000 },
  bedsMin: 4,
  high: ['North Gwinnett'],
  builtSince: 2020,
  readOn: '2026-12-18',
});

const home = { price: 760_000, beds: 5, high: 'North Gwinnett', middle: 'North Gwinnett' };

describe('homeFitsBrief', () => {
  it('takes a home inside the price with the bedrooms and the school', () => {
    expect(homeFitsBrief(home, brief)).toBe(true);
  });

  it('leaves out a price outside, too few bedrooms, another school and a home with no price', () => {
    expect(homeFitsBrief({ ...home, price: 860_000 }, brief)).toBe(false);
    expect(homeFitsBrief({ ...home, price: 640_000 }, brief)).toBe(false);
    expect(homeFitsBrief({ ...home, beds: 3 }, brief)).toBe(false);
    expect(homeFitsBrief({ ...home, high: 'Lanier' }, brief)).toBe(false);
    expect(homeFitsBrief({ ...home, price: null }, brief)).toBe(false);
  });

  it('takes only a new home when the brief says so', () => {
    const strict = pickBriefSchema.parse({
      price: { max: 900_000 },
      builtSince: 2015,
      builtRequired: true,
      readOn: '2026-12-18',
    });
    expect(homeFitsBrief({ ...home, built: 2019, condition: ['Resale'] }, strict)).toBe(true);
    expect(homeFitsBrief({ ...home, built: 2003, condition: ['Resale'] }, strict)).toBe(false);
    expect(homeFitsBrief({ ...home, built: null, condition: ['New Construction'] }, strict)).toBe(
      true,
    );
    expect(homeFitsBrief(home, strict)).toBe(false);
  });

  it('does not hold a listing that names no school against its community', () => {
    expect(homeFitsBrief({ ...home, high: null }, brief)).toBe(true);
  });
});

describe('briefWords', () => {
  it('says the price, the bedrooms and the school', () => {
    expect(briefWords(brief)).toEqual([
      '$650K – $850K',
      '4+ bedrooms',
      'North Gwinnett High',
      'Built 2020 or later preferred',
    ]);
  });

  it('says the year, the place to stay near and the preferences where the buyer asked', () => {
    const b = pickBriefSchema.parse({
      price: { max: 700_000 },
      bedsMin: 3,
      builtSince: 2015,
      builtRequired: true,
      oneLevel: true,
      noHoa: true,
      anchor: { name: 'Windermere', lat: 34.1, lng: -84.1, minutes: 30 },
      readOn: '2026-12-18',
    });
    expect(briefWords(b)).toEqual([
      'Under $700K',
      '3+ bedrooms',
      'Built 2015 or later',
      'Within 30 min of Windermere',
      'One level preferred',
      'No HOA preferred',
    ]);
  });

  it('says a price with no floor as under, and two schools as either', () => {
    const b = pickBriefSchema.parse({
      price: { max: 1_200_000 },
      high: ['Northview', 'Lambert'],
      middle: ['Riverwatch'],
      readOn: '2026-12-18',
    });
    expect(briefWords(b)).toEqual([
      'Under $1.2M',
      'Northview or Lambert High',
      'Riverwatch Middle',
    ]);
  });
});

describe('basisWords', () => {
  it('says when the homes were built and how many that fit were sold', () => {
    expect(basisWords({ sold: 4, soldNew: 4, built: { from: 2019, to: 2022 } })).toEqual([
      'Built 2019–2022',
      '4 homes that fit sold here in the past year',
    ]);
    expect(basisWords({ sold: 1, soldNew: 0, built: { from: 2003, to: 2003 } })).toEqual([
      'Built 2003',
      '1 home that fits sold here in the past year',
    ]);
  });

  it('leads with the drive to the place the brief names', () => {
    expect(
      basisWords(
        { sold: 2, soldNew: 0, built: { from: 2021, to: 2023 }, drive: { min: 24, max: 31 } },
        'Duluth',
      ),
    ).toEqual([
      '24 min to Duluth',
      'Built 2021–2023',
      '2 homes that fit sold here in the past year',
    ]);
  });

  it('says nothing of a community the feed was not read for, or with no sale', () => {
    expect(basisWords(undefined)).toEqual([]);
    expect(basisWords({ sold: 0, soldNew: 0, built: null })).toEqual([]);
  });
});

describe('homeFreshness', () => {
  it('reads new from the listing or the year, redone from the listing alone', () => {
    expect(homeFreshness({ built: null, condition: ['New Construction'] }, brief)).toBe('new');
    expect(homeFreshness({ built: 2021, condition: ['Resale'] }, brief)).toBe('new');
    expect(homeFreshness({ built: 1999, condition: ['Updated/Remodeled'] }, brief)).toBe('redone');
    expect(homeFreshness({ built: 1999, condition: ['Resale'] }, brief)).toBeNull();
  });
});

describe('pickBriefOf', () => {
  it('reads a stored brief that still carries a dropped field', () => {
    expect(pickBriefOf({ ...brief, lang: 'zh' })?.bedsMin).toBe(4);
  });

  it('reads a stored brief, and nothing from a list without one or one out of shape', () => {
    expect(pickBriefOf(brief)?.bedsMin).toBe(4);
    expect(pickBriefOf(null)).toBeNull();
    expect(pickBriefOf({ price: 'cheap' })).toBeNull();
  });
});

describe('what a brief prefers, said of the place and of the home', () => {
  const facts = { sold: 3, soldNew: 3, built: { from: 2024, to: 2025 }, oneLevel: 4, noHoa: 0 };

  it('counts the one-level homes and says what the association asks', () => {
    expect(
      basisWords(facts, undefined, { oneLevel: true, noHoa: true, duesMonthly: 238.6 }),
    ).toEqual([
      '4 one-level homes for sale or sold this year',
      'HOA about $239 a month',
      'Built 2024–2025',
      '3 homes that fit sold here in the past year',
    ]);
    expect(
      basisWords({ ...facts, oneLevel: 1, noHoa: 2 }, undefined, { oneLevel: true, noHoa: true }),
    ).toEqual([
      '1 one-level home for sale or sold this year',
      '2 homes with no HOA for sale or sold this year',
      'Built 2024–2025',
      '3 homes that fit sold here in the past year',
    ]);
  });

  it('says neither for a brief that prefers neither', () => {
    expect(basisWords(facts)).toEqual([
      'Built 2024–2025',
      '3 homes that fit sold here in the past year',
    ]);
  });

  it('tags a home by its own listing', () => {
    const prefers = { oneLevel: true, noHoa: true };
    expect(homeTags({ oneLevel: true, hoa: { none: true, monthly: null } }, prefers)).toEqual([
      'One level',
      'No HOA',
    ]);
    expect(homeTags({ oneLevel: false, hoa: { none: false, monthly: 95.4 } }, prefers)).toEqual([
      'HOA $95/mo',
    ]);
    expect(homeTags({ oneLevel: true, hoa: null }, { oneLevel: false, noHoa: false })).toEqual([]);
  });
});
