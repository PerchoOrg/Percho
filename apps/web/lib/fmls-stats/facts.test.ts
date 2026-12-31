import { describe, expect, it } from 'vitest';
import {
  type FactsRow,
  buildHomeFacts,
  cityPrices,
  monthlyDues,
  rowsByCommunity,
  salesByCommunity,
  schoolKey,
  schoolsNamed,
  wholeOf,
} from './facts';

const AT = { lat: 34.05, lng: -84.2 };

function sale(over: Partial<FactsRow> = {}): FactsRow {
  return {
    ListingKey: Math.random().toString(36).slice(2),
    SubdivisionName: 'Windward',
    CountyOrParish: 'Fulton - GA',
    Latitude: AT.lat,
    Longitude: AT.lng,
    PropertySubType: 'Single Family Residence',
    YearBuilt: 1996,
    BuildingAreaTotal: 3900,
    LotSizeAcres: 0.4,
    AssociationFee: 960,
    AssociationFeeFrequency: 'Annually',
    CommunityFeatures: ['Pool', 'Tennis Court(s)', 'Lake'],
    ...over,
  };
}

const windward = { id: 'w', name: 'Windward', county: 'Fulton', ...AT };

describe('monthlyDues', () => {
  it('brings every billing period to a month', () => {
    expect(monthlyDues(1200, 'Annually')).toBe(100);
    expect(monthlyDues(300, 'Quarterly')).toBe(100);
    expect(monthlyDues(600, 'Semi-Annually')).toBe(100);
    expect(monthlyDues(100, 'Monthly')).toBe(100);
  });

  it('says nothing when the fee or its period is missing', () => {
    expect(monthlyDues(1200, null)).toBeNull();
    expect(monthlyDues(0, 'Monthly')).toBeNull();
    expect(monthlyDues(null, 'Monthly')).toBeNull();
  });
});

describe('buildHomeFacts', () => {
  it('reads a community from the sales under its name, however the name is written', () => {
    const closed = [
      sale(),
      sale({ SubdivisionName: 'WINDWARD PH 3', YearBuilt: 1990 }),
      sale({ SubdivisionName: 'Windward Unit II', YearBuilt: 2000 }),
      sale({ YearBuilt: 1986, BuildingAreaTotal: 2500 }),
      sale({ YearBuilt: 1998, BuildingAreaTotal: 7300 }),
    ];
    const [facts] = buildHomeFacts({ closed, active: [sale()], communities: [windward] });
    expect(facts?.sales).toBe(5);
    expect(facts?.active).toBe(1);
    expect(facts?.fmlsNames).toEqual(['windward']);
    expect(facts?.built).toEqual({ lo: 1986, mid: 1996, hi: 2000 });
    expect(facts?.kindShare).toEqual({ house: 1, townhome: 0, condo: 0 });
    expect(facts?.duesMonthly).toEqual({ lo: 80, mid: 80, hi: 80, sales: 5 });
    expect(facts?.amenityShare.pool).toBe(1);
    expect(facts?.amenityShare.golf).toBe(0);
  });

  it("reads a community's own figures from one sale on; none, no entry (phase1574)", () => {
    const one = sale({ ClosePrice: 640_000, YearBuilt: 1988, BedroomsTotal: 4 });
    const [facts] = buildHomeFacts({ closed: [one], active: [], communities: [windward] });
    expect(facts).toMatchObject({
      sales: 1,
      fmlsNames: ['windward'],
      price: { lo: 640_000, mid: 640_000, hi: 640_000, basis: 'sold', count: 1 },
      built: { lo: 1988, mid: 1988, hi: 1988 },
      beds: { mid: 4 },
      kindShare: { house: 1 },
      duesMonthly: { mid: 80, sales: 1 },
      schools: null,
    });
    expect(buildHomeFacts({ closed: [], active: [], communities: [windward] })).toEqual([]);
  });

  it('ranges the price over the 10th to the 90th sale', () => {
    const closed = [400, 450, 500, 550, 600, 650, 700, 750, 800, 1200].map((k) =>
      sale({ ClosePrice: k * 1000 }),
    );
    const [facts] = buildHomeFacts({
      closed,
      active: [sale({ ListPrice: 2_000_000 })],
      communities: [windward],
    });
    expect(facts?.price).toEqual({
      lo: 450_000,
      mid: 625_000,
      hi: 1_200_000,
      basis: 'sold',
      count: 10,
    });
  });

  it('ranges by what is for sale when nothing sold, and keeps only that', () => {
    const active = [600, 650, 700].map((k) => sale({ ListPrice: k * 1000 }));
    const [facts] = buildHomeFacts({ closed: [], active, communities: [windward] });
    expect(facts?.price).toEqual({
      lo: 600_000,
      mid: 650_000,
      hi: 700_000,
      basis: 'asking',
      count: 3,
    });
    expect(facts?.sales).toBe(0);
    expect(facts?.built).toBeNull();
    // One sale, and the price is what it sold for.
    const [sold] = buildHomeFacts({
      closed: [sale({ ClosePrice: 500_000 })],
      active,
      communities: [windward],
    });
    expect(sold?.price).toMatchObject({ mid: 500_000, basis: 'sold', count: 1 });
  });

  it('names what the homes for sale are listed under, with nothing sold', () => {
    const oldTown = { id: 'o', name: 'Old Town Suwanee', county: 'Gwinnett', ...AT };
    const active = [
      sale({
        SubdivisionName: 'Old Town Suwanee/Main Street',
        CountyOrParish: 'Gwinnett - GA',
        ListPrice: 849_900,
      }),
    ];
    const [facts] = buildHomeFacts({ closed: [], active, communities: [oldTown] });
    expect(facts?.active).toBe(1);
    expect(facts?.fmlsNames).toEqual(['old town suwanee main street']);
  });

  it('leaves out a price that is a lot or a typo', () => {
    const closed = [1, 2, 3, 4, 5].map(() => sale({ ClosePrice: 500_000 }));
    closed.push(sale({ ClosePrice: 5_000 }));
    const [facts] = buildHomeFacts({ closed, active: [], communities: [windward] });
    expect(facts?.price).toMatchObject({ lo: 500_000, hi: 500_000, count: 5 });
  });

  it("counts a community's sections with it", () => {
    const closed = [
      ...Array.from({ length: 3 }, () => sale()),
      ...Array.from({ length: 3 }, () => sale({ SubdivisionName: 'Windward Lake Shore' })),
    ];
    const [facts] = buildHomeFacts({ closed, active: [], communities: [windward] });
    expect(facts?.sales).toBe(6);
    expect(facts?.fmlsNames).toEqual(['windward', 'windward lake shore']);
  });

  it('does not hand a section the whole master community', () => {
    const closed = [
      ...Array.from({ length: 6 }, () => sale()),
      ...Array.from({ length: 5 }, () => sale({ SubdivisionName: 'Windward Cove' })),
    ];
    const cove = { id: 'c', name: 'Windward Cove', county: 'Fulton', ...AT };
    const [facts] = buildHomeFacts({ closed, active: [], communities: [cove] });
    expect(facts?.sales).toBe(5);
  });

  it('falls back to the shorter name the feed uses when its own finds nothing', () => {
    const closed = Array.from({ length: 5 }, () =>
      sale({ SubdivisionName: 'Palisades', CountyOrParish: 'Forsyth - GA' }),
    );
    const palisades = {
      id: 'p',
      name: 'Palisades at Sawnee Village',
      county: 'Forsyth',
      ...AT,
    };
    const [facts] = buildHomeFacts({ closed, active: [], communities: [palisades] });
    expect(facts?.fmlsNames).toEqual(['palisades']);
  });

  it("never takes the sales an agent filed under the city's own name", () => {
    const closed = [sale({ SubdivisionName: 'Dunwoody' })];
    const commons = { id: 'd', name: 'Dunwoody Commons', county: 'Fulton', ...AT };
    expect(buildHomeFacts({ closed, active: [], communities: [commons] })).toHaveLength(1);
    expect(
      buildHomeFacts({ closed, active: [], communities: [{ ...commons, city: 'Dunwoody' }] }),
    ).toEqual([]);
  });

  it('takes the names written for it by hand', () => {
    const closed = Array.from({ length: 5 }, () =>
      sale({ SubdivisionName: 'Del Webb Chateau Elan', CountyOrParish: 'Gwinnett - GA' }),
    );
    const delWebb = { id: 'd', name: 'Del Webb at Chateau Elan', county: 'Gwinnett', ...AT };
    expect(buildHomeFacts({ closed, active: [], communities: [delWebb] })).toEqual([]);
    const [facts] = buildHomeFacts({
      closed,
      active: [],
      communities: [delWebb],
      aliases: new Map([['d', ['Del Webb Chateau Elan']]]),
    });
    expect(facts?.sales).toBe(5);
  });

  it('counts no neighbour whose name begins with its own', () => {
    const vickery = { id: 'v', name: 'Vickery', county: 'Fulton', ...AT };
    const lake = { id: 'l', name: 'Vickery Lake', county: 'Fulton', ...AT };
    const closed = [
      sale({ SubdivisionName: 'Vickery' }),
      sale({ SubdivisionName: 'Vickery Lake' }),
      sale({ SubdivisionName: 'Vickery Lake Ph 2' }),
      sale({ SubdivisionName: 'Vickery Village' }),
    ];
    const communities = [vickery, lake];
    const sales = (neighbours?: ReadonlyMap<string, readonly string[]>) =>
      buildHomeFacts({ closed, active: [], communities, neighbours }).map((f) => f.sales);
    expect(sales()).toEqual([4, 2]);
    expect(sales(new Map([['v', ['Vickery Lake']]]))).toEqual([2, 2]);
    const homes = rowsByCommunity({
      rows: closed,
      communities,
      neighbours: new Map([['v', ['Vickery Lake']]]),
    });
    expect(homes.get('v')?.map((r) => r.SubdivisionName)).toEqual(['Vickery', 'Vickery Village']);
    const sold = salesByCommunity({
      closed,
      communities,
      neighbours: new Map([['v', ['Vickery Lake']]]),
    });
    expect([sold.get('v')?.length, sold.get('l')?.length]).toEqual([2, 2]);
  });

  it('has no sales for a section whose figures are the larger place’s', () => {
    const whole = { id: 'w', name: 'Windward', county: 'Fulton', ...AT };
    const section = { id: 's', name: 'Windward - New Port Bay', county: 'Fulton', ...AT };
    const closed = [sale({ SubdivisionName: 'Windward' }), sale({ SubdivisionName: 'Windward' })];
    const sold = salesByCommunity({ closed, communities: [whole, section] });
    expect([sold.get('w')?.length, sold.has('s')]).toEqual([2, false]);
  });

  it('leaves out a namesake across the county', () => {
    const closed = [
      ...Array.from({ length: 5 }, () => sale()),
      ...Array.from({ length: 4 }, () => sale({ Latitude: AT.lat + 0.2 })),
    ];
    const [facts] = buildHomeFacts({ closed, active: [], communities: [windward] });
    expect(facts?.sales).toBe(5);
  });

  it('says how many sales the dues are read from', () => {
    const closed = [
      sale(),
      sale(),
      ...Array.from({ length: 4 }, () => sale({ AssociationFee: null })),
    ];
    const [facts] = buildHomeFacts({ closed, active: [], communities: [windward] });
    // Two of six: the page builder takes them for nobody's dues (`paysDues`).
    expect(facts?.duesMonthly).toEqual({ lo: 80, mid: 80, hi: 80, sales: 2 });
  });

  it('files a mixed community under each kind it sells', () => {
    const closed = [
      ...Array.from({ length: 6 }, () => sale()),
      ...Array.from({ length: 4 }, () => sale({ PropertySubType: 'Townhouse' })),
    ];
    const [facts] = buildHomeFacts({ closed, active: [], communities: [windward] });
    expect(facts?.kindShare).toEqual({ house: 0.6, townhome: 0.4, condo: 0 });
  });
});

describe('buildHomeFacts — bedrooms and what a home has', () => {
  const facts = (rows: FactsRow[]) =>
    buildHomeFacts({ closed: rows, active: [], communities: [windward] })[0];

  it('ranges the bedrooms and leaves out a figure that is no bedroom count', () => {
    const f = facts([
      ...[3, 4, 4, 4, 5, 5].map((BedroomsTotal) => sale({ BedroomsTotal })),
      sale({ BedroomsTotal: 0 }),
      sale({ BedroomsTotal: 40 }),
      sale({ BedroomsTotal: null }),
    ]);
    expect(f?.beds).toEqual({ lo: 3, mid: 4, hi: 5 });
  });

  it('counts a basement the feed names, and not "None" or a crawl space', () => {
    const f = facts([
      sale({ Basement: ['Finished', 'Daylight'] }),
      sale({ Basement: 'Unfinished' }),
      sale({ Basement: ['None'] }),
      sale({ Basement: ['Crawl Space'] }),
      sale({ Basement: [] }),
      sale({ Basement: null }),
      sale({}),
      sale({ Basement: ['Slab/None'] }),
    ]);
    expect(f?.featureShare?.basement).toBe(0.25);
  });

  it('gives the share with a bedroom on the main level and with a third garage space', () => {
    const f = facts([
      sale({ MainLevelBedrooms: 1, GarageSpaces: 3 }),
      sale({ MainLevelBedrooms: 2, GarageSpaces: 2 }),
      sale({ MainLevelBedrooms: 0, GarageSpaces: 4 }),
      sale({ MainLevelBedrooms: null, GarageSpaces: null }),
      sale({}),
    ]);
    expect(f?.featureShare).toEqual({ mainBedroom: 0.4, basement: 0, garage3: 0.4 });
  });

  it('reads a fitness centre, trails and a dog park off what the listings name', () => {
    const named = ['Fitness Center', 'Near Trails/Greenway', 'Dog Park'];
    const f = facts([
      ...[0, 1, 2].map(() => sale({ CommunityFeatures: named })),
      sale({ CommunityFeatures: ['Gymnastics'] }),
      sale({ CommunityFeatures: ['Pool'] }),
    ]);
    expect(f?.amenityShare).toMatchObject({ fitness: 0.6, trails: 0.6, dogpark: 0.6 });
  });

  it('carries neither for a community with nothing sold', () => {
    const f = buildHomeFacts({
      closed: [],
      active: [sale({ ListPrice: 700_000 })],
      communities: [windward],
    })[0];
    expect(f?.beds).toBeNull();
    expect(f?.featureShare).toBeNull();
  });
});

describe('cityPrices (phase1101)', () => {
  const sold = (City: string, ClosePrice: number, StateOrProvince = 'GA') =>
    sale({ City, ClosePrice, StateOrProvince });
  const cities = [
    { id: 'suwanee', name: 'Suwanee', state: 'GA' },
    { id: 'buford', name: 'Buford', state: 'GA' },
  ];

  it("ranges each city's sales under its own name, whatever the case", () => {
    const rows = [
      ...[400, 500, 600, 700, 800].map((k) => sold('Suwanee', k * 1000)),
      sold('SUWANEE', 900_000),
      sold('Suwanee', 5_000), // a lot or a typo
      ...[1, 2, 3, 4].map(() => sold('Buford', 450_000)),
    ];
    expect(cityPrices(rows, cities)).toEqual([
      { cityId: 'suwanee', sales: 6, price: { lo: 400_000, mid: 650_000, hi: 900_000 } },
      { cityId: 'buford', sales: 4, price: { lo: 450_000, mid: 450_000, hi: 450_000 } },
    ]);
  });

  it("leaves out another state's city of the same name", () => {
    const rows = [1, 2, 3, 4, 5].map(() => sold('Suwanee', 500_000, 'SC'));
    expect(cityPrices(rows, cities)).toEqual([]);
  });
});

describe('rowsByCommunity', () => {
  const keys = (rows: FactsRow[] | undefined) => (rows ?? []).map((r) => r.ListingKey).sort();

  it('files a home for sale under the community whose name it carries, sections included', () => {
    const rows = [
      sale({ ListingKey: 'a' }),
      sale({ ListingKey: 'b', SubdivisionName: 'Windward Lake Shore' }),
      sale({ ListingKey: 'c', SubdivisionName: 'Somewhere Else' }),
    ];
    const by = rowsByCommunity({ rows, communities: [windward] });
    expect(keys(by.get('w'))).toEqual(['a', 'b']);
    expect(by.size).toBe(1);
  });

  it('gives a home two communities claim to the one centred nearer to it', () => {
    // The section is its own community here, a kilometre up the road.
    const shore = {
      id: 's',
      name: 'Windward Lake Shore',
      county: 'Fulton',
      lat: 34.06,
      lng: -84.2,
    };
    const rows = [
      sale({ ListingKey: 'near-master' }),
      sale({
        ListingKey: 'in-section',
        SubdivisionName: 'Windward Lake Shore',
        Latitude: 34.059,
      }),
    ];
    const by = rowsByCommunity({ rows, communities: [windward, shore] });
    expect(keys(by.get('w'))).toEqual(['near-master']);
    expect(keys(by.get('s'))).toEqual(['in-section']);
  });
});

describe('schoolsNamed', () => {
  const named = (ElementarySchool: string | null, n: number) =>
    Array.from({ length: n }, () => sale({ ElementarySchool }));

  it('names the school the listings name, under its commonest spelling', () => {
    const rows = [...named("Puckett's Mill", 6), ...named('PUCKETTS MILL ELEMENTARY', 2)];
    expect(schoolsNamed(rows)).toEqual({
      elementary: [{ name: "Puckett's Mill", listings: 8 }],
    });
  });

  it("leaves out one agent's slip, and keeps both where two schools serve a place", () => {
    const rows = [
      ...named('Creek View', 30),
      ...named('Lake Windward', 12),
      ...named('Manning Oaks', 1),
    ];
    expect(schoolsNamed(rows)?.elementary).toEqual([
      { name: 'Creek View', listings: 30 },
      { name: 'Lake Windward', listings: 12 },
    ]);
  });

  it('says nothing of a level fewer than five listings name', () => {
    expect(
      schoolsNamed([...named('Creek View', 4), ...named('Other', 9), ...named(null, 9)]),
    ).toBeNull();
  });

  it("reads the feed's county suffix and initials as part of no name", () => {
    expect(schoolKey('Davis - Cobb')).toBe('davis');
    expect(schoolKey('E. T. Booth')).toBe(schoolKey('E.T. Booth'));
    expect(schoolKey('High Point Elementary School')).toBe('high point');
    expect(schoolKey('Cobb - Other')).toBe('');
    expect(schoolsNamed(named('Woodland - Fulton', 5))?.elementary?.[0]?.name).toBe('Woodland');
  });
});

describe('wholeOf (phase1578)', () => {
  it("is null where the sales are the community's own, or its sections'", () => {
    expect(wholeOf('Windward', ['windward', 'windward lake shore'])).toBeNull();
    expect(wholeOf('Windward', ['windward lake shore'])).toBeNull();
    // Another name written down for it by hand.
    expect(wholeOf('Del Webb at Chateau Elan', ['del webb chateau elan'])).toBeNull();
  });
  it("names the larger place, as the community's own name writes it", () => {
    expect(wholeOf('Windward - New Port Bay', ['windward'])).toBe('Windward');
    expect(wholeOf("Shore's Edge at the Lakes of Stonebridge", ['shores edge'])).toBe(
      "Shore's Edge",
    );
    // The longest name is the nearest place.
    expect(wholeOf('Oak Grove Valley East', ['oak grove', 'oak grove valley'])).toBe(
      'Oak Grove Valley',
    );
  });
  it('a plat number or a stray "the" is the same place', () => {
    for (const [name, feed] of [
      ['Falls of Autry Mill, the', 'falls of autry mill'],
      ['Brook Glen U-5b', 'brook glen'],
      ['Hopewell Reserve West Ph1', 'hopewell reserve west'],
      ['Embry Hills #3 P', 'embry hills'],
      ['Lake Ivanhoe # 3 Revis', 'lake ivanhoe'],
    ] as const)
      expect(wholeOf(name, [feed])).toBeNull();
  });
});
