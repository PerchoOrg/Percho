import { buyerBriefSchema } from '@/lib/zod/buyer-brief';
import { describe, expect, it } from 'vitest';
import {
  type BriefRow,
  briefFilter,
  fitsBrief,
  hasNoHoa,
  isNew,
  isOneLevel,
  isRedone,
  namesFilter,
  schoolShare,
  tallyBrief,
} from './match';

const brief = buyerBriefSchema.parse({
  label: 'test',
  price: { min: 650_000, max: 850_000 },
  bedsMin: 4,
  high: ['North Gwinnett'],
  notCities: ['Buford'],
  builtSince: 2020,
});

let n = 0;
function home(over: Partial<BriefRow> = {}): BriefRow {
  n += 1;
  return {
    ListingKey: `k${n}`,
    SubdivisionName: 'Harvest Park',
    CountyOrParish: 'Gwinnett - GA',
    City: 'Suwanee',
    Latitude: 34.06,
    Longitude: -84.07,
    YearBuilt: 2016,
    BedroomsTotal: 5,
    ListPrice: 760_000,
    ClosePrice: 750_000,
    PropertyCondition: ['Resale'],
    HighSchool: 'North Gwinnett',
    MiddleOrJuniorSchool: 'North Gwinnett',
    ...over,
  };
}

describe('briefFilter', () => {
  it('asks the feed for the price, the bedrooms and the school', () => {
    expect(briefFilter(brief, 'Active')).toBe(
      "PropertyType eq 'Residential' and StandardStatus eq 'Active' and ListPrice ge 650000 and " +
        "ListPrice le 850000 and BedroomsTotal ge 4 and (contains(tolower(HighSchool),'north gwinnett'))",
    );
  });

  it('reads sold homes by what they closed at, since a date', () => {
    const filter = briefFilter(brief, 'Closed', '2025-12-01');
    expect(filter).toContain("StandardStatus eq 'Closed' and CloseDate ge 2025-12-01");
    expect(filter).toContain('ClosePrice ge 650000 and ClosePrice le 850000');
  });

  it('offers several schools as either, and doubles a quote', () => {
    const two = buyerBriefSchema.parse({
      label: 't',
      price: { max: 1 },
      high: ['Northview', "St Pius'"],
    });
    expect(briefFilter(two, 'Active')).toContain(
      "(contains(tolower(HighSchool),'northview') or contains(tolower(HighSchool),'st pius'''))",
    );
  });
});

describe('fitsBrief', () => {
  it('takes a home that meets every condition', () => {
    expect(fitsBrief(home(), brief, 'Active')).toBe(true);
  });

  it('leaves out the wrong school, too few bedrooms, a price outside and a city ruled out', () => {
    expect(fitsBrief(home({ HighSchool: 'Lanier' }), brief, 'Active')).toBe(false);
    expect(fitsBrief(home({ HighSchool: null }), brief, 'Active')).toBe(false);
    expect(fitsBrief(home({ BedroomsTotal: 3 }), brief, 'Active')).toBe(false);
    expect(fitsBrief(home({ ListPrice: 900_000 }), brief, 'Active')).toBe(false);
    expect(fitsBrief(home({ City: 'BUFORD' }), brief, 'Active')).toBe(false);
  });

  it('judges a sold home by what it closed at', () => {
    expect(fitsBrief(home({ ListPrice: 900_000, ClosePrice: 840_000 }), brief, 'Closed')).toBe(
      true,
    );
    expect(fitsBrief(home({ ClosePrice: null }), brief, 'Closed')).toBe(false);
  });

  it('keeps to the cities named, when any are', () => {
    const here = buyerBriefSchema.parse({
      label: 't',
      price: { max: 900_000 },
      cities: ['Suwanee'],
    });
    expect(fitsBrief(home(), here, 'Active')).toBe(true);
    expect(fitsBrief(home({ City: 'Sugar Hill' }), here, 'Active')).toBe(false);
  });
});

describe('isNew, isRedone', () => {
  it('counts a home new by the feed’s word or by its year', () => {
    expect(isNew(home({ PropertyCondition: ['New Construction'], YearBuilt: null }), brief)).toBe(
      true,
    );
    expect(isNew(home({ YearBuilt: 2021 }), brief)).toBe(true);
    expect(isNew(home({ YearBuilt: 2016 }), brief)).toBe(false);
  });

  it('counts a home redone only where the listing says so', () => {
    expect(isRedone(home({ PropertyCondition: 'Updated/Remodeled' }))).toBe(true);
    expect(isRedone(home())).toBe(false);
  });
});

describe('tallyBrief', () => {
  it('counts the fitting homes by community, most for sale first', () => {
    const out = tallyBrief({
      brief,
      active: [
        home({ SubdivisionName: 'Harvest Park Ph 2', ListPrice: 700_000 }),
        home({ SubdivisionName: 'HARVEST PARK', ListPrice: 820_000, YearBuilt: 2022 }),
        home({ SubdivisionName: 'Harvest Park', PropertyCondition: ['Updated/Remodeled'] }),
        home({ SubdivisionName: 'Edinburgh', YearBuilt: 2004 }),
        home({ SubdivisionName: 'Edinburgh', BedroomsTotal: 3 }),
      ],
      closed: [
        home({ SubdivisionName: 'Edinburgh', YearBuilt: 2003 }),
        home({ SubdivisionName: 'Edinburgh', YearBuilt: 2005 }),
        home({ SubdivisionName: 'Harvest Park', PropertyCondition: ['New Construction'] }),
      ],
    });
    expect(out.map((c) => [c.key, c.active, c.sold])).toEqual([
      ['harvest park', 3, 1],
      ['edinburgh', 1, 2],
    ]);
    expect(out[0]).toMatchObject({
      county: 'Gwinnett',
      city: 'Suwanee',
      activeNew: 1,
      activeRedone: 1,
      soldNew: 1,
      asking: { from: 700_000, to: 820_000 },
      built: { from: 2016, to: 2022 },
    });
    expect(out[1]?.built).toEqual({ from: 2003, to: 2005 });
  });

  it('keeps the same name in two counties apart, and the nameless as one last line', () => {
    const out = tallyBrief({
      brief,
      active: [
        home({ SubdivisionName: 'None' }),
        home({ SubdivisionName: null }),
        home({ SubdivisionName: 'Edinburgh', CountyOrParish: 'Forsyth - GA' }),
        home({ SubdivisionName: 'Edinburgh' }),
      ],
      closed: [],
    });
    expect(out.map((c) => `${c.key}|${c.county}|${c.active}`)).toEqual([
      'edinburgh|Forsyth|1',
      'edinburgh|Gwinnett|1',
      '||2',
    ]);
  });
});

describe('schoolShare', () => {
  it('counts, of a community’s listings that name a school, those that name the brief’s', () => {
    const rows = [
      ...Array.from({ length: 30 }, () =>
        home({ SubdivisionName: 'Hedgerows', HighSchool: 'Seckinger' }),
      ),
      home({ SubdivisionName: 'Hedgerows Ph 2', HighSchool: 'North Gwinnett' }),
      home({ SubdivisionName: 'Hedgerows', HighSchool: null }),
      home({ SubdivisionName: 'Harvest Park' }),
      home({ SubdivisionName: 'None' }),
    ];
    const share = schoolShare(rows, brief);
    expect(share.get('hedgerows|Gwinnett')).toEqual({ named: 1, of: 31 });
    expect(share.get('harvest park|Gwinnett')).toEqual({ named: 1, of: 1 });
    expect(share.size).toBe(2);
  });

  it('asks both schools of a brief that names both, and nothing of one that names none', () => {
    const both = buyerBriefSchema.parse({
      label: 't',
      price: { max: 1 },
      high: ['Lambert'],
      middle: ['Riverwatch'],
    });
    const rows = [
      home({ HighSchool: 'Lambert', MiddleOrJuniorSchool: 'Riverwatch' }),
      home({ HighSchool: 'Lambert', MiddleOrJuniorSchool: 'South Forsyth' }),
    ];
    expect(schoolShare(rows, both).get('harvest park|Gwinnett')).toEqual({ named: 1, of: 2 });
    const none = buyerBriefSchema.parse({ label: 't', price: { max: 1 } });
    expect(schoolShare(rows, none).size).toBe(0);
  });
});

describe('namesFilter', () => {
  it('asks for every listing of the named subdivisions, sold ones since a date', () => {
    expect(namesFilter(['Hedgerows', "St. Ive's"], 'Closed', '2024-12-01')).toBe(
      "PropertyType eq 'Residential' and StandardStatus eq 'Closed' and CloseDate ge 2024-12-01 and " +
        "(contains(tolower(SubdivisionName),'hedgerows') or contains(tolower(SubdivisionName),'st. ive''s'))",
    );
  });
});

describe('a brief that takes only new homes, counts one level and no association, and names a place', () => {
  const b = buyerBriefSchema.parse({
    label: 't',
    price: { max: 700_000 },
    bedsMin: 3,
    builtSince: 2015,
    builtRequired: true,
    oneLevel: true,
    noHoa: true,
    cities: ['Cumming'],
    anchor: { name: 'Windermere', lat: 34.1, lng: -84.15, minutes: 30 },
  });

  it('asks the feed for the city and the box a drive could reach, and for the year on sold homes', () => {
    const active = briefFilter(b, 'Active');
    expect(active).toContain("(contains(tolower(City),'cumming'))");
    expect(active).toContain(
      'Latitude ge 33.7757 and Latitude le 34.4243 and Longitude ge -84.5413 and Longitude le -83.7587',
    );
    expect(active).not.toContain('YearBuilt');
    expect(briefFilter(b, 'Closed', '2025-12-01')).toContain('YearBuilt ge 2015');
  });

  it('fits only a home built since the year or new by the listing', () => {
    const cumming = { City: 'Cumming', ListPrice: 600_000 };
    expect(fitsBrief(home({ ...cumming, YearBuilt: 2018 }), b, 'Active')).toBe(true);
    expect(fitsBrief(home({ ...cumming, YearBuilt: 2004 }), b, 'Active')).toBe(false);
    expect(
      fitsBrief(
        home({ ...cumming, YearBuilt: null, PropertyCondition: ['Under Construction'] }),
        b,
        'Active',
      ),
    ).toBe(true);
  });

  it('reads one level and no association from the listing’s own words', () => {
    expect(isOneLevel(home({ Levels: ['One'] }))).toBe(true);
    expect(isOneLevel(home({ Levels: ['One and One Half'] }))).toBe(false);
    expect(isOneLevel(home({ Levels: 'Two' }))).toBe(false);
    expect(hasNoHoa(home({ AssociationYN: false }))).toBe(true);
    expect(hasNoHoa(home({ AssociationYN: null }))).toBe(false);
  });

  it('counts them beside the fit', () => {
    const base = { City: 'Cumming', ListPrice: 600_000, ClosePrice: 600_000, YearBuilt: 2019 };
    const out = tallyBrief({
      brief: b,
      active: [
        home({ ...base, Levels: ['One'], AssociationYN: false }),
        home({ ...base, Levels: ['Two'], AssociationYN: true }),
      ],
      closed: [home({ ...base, Levels: ['One'], AssociationYN: true })],
    });
    expect(out[0]).toMatchObject({
      active: 2,
      activeOneLevel: 1,
      activeNoHoa: 1,
      sold: 1,
      soldOneLevel: 1,
      soldNoHoa: 0,
    });
  });
});
