import { usdShort } from '@percho/shared/money';
import { describe, expect, it } from 'vitest';
import { communityProfileSchema } from '../zod/community-profile';
import {
  type BuildCommunity,
  type BuildInputs,
  type BuildSchool,
  type SoldFacts,
  buildContext,
  buildProfile,
  mergeProfile,
  milesBetween,
} from './profile-build';

const years = (from: number, values: number[]) =>
  values.map((value, i) => ({ year: from + i, value }));

/** Forty communities in Alpharetta; only the first few say anything unusual. */
function community(i: number, over: Partial<BuildCommunity> = {}): BuildCommunity {
  return {
    slug: `c${i}`,
    city: 'Alpharetta',
    county: 'Fulton',
    lat: 34.07,
    lng: -84.25,
    residents_count: String(100 + i * 10),
    attributes: ['Peaceful', 'Family Friendly', 'Nice'],
    nextdoor_url: `https://nextdoor.com/neighborhood/c${i}/`,
    website: null,
    ...over,
  };
}

const school = (
  name: string,
  level: BuildSchool['level'],
  pct: number,
  lat = 34.07,
): BuildSchool => ({
  name,
  level,
  pct,
  lat,
  lng: -84.25,
});

const subject = community(0, {
  slug: 'windward',
  residents_count: '4,589',
  attributes: ['Convenient', 'Peaceful', 'Family Friendly', 'Safe', 'Nice', ' Quiet '],
  website: 'https://example.org/',
});

const inputs: BuildInputs = {
  communities: [subject, ...Array.from({ length: 39 }, (_, i) => community(i + 1))],
  schools: [
    school('Near Elementary School', 'elementary', 95),
    school('Far Elementary School', 'elementary', 99, 34.3),
    ...Array.from({ length: 98 }, (_, i) => school(`E${i}`, 'elementary', i / 2, 40)),
    school('Near Middle School', 'middle', 50),
    school('Other Middle School', 'middle', 80, 40),
    school('Listed High School', 'high', 70, 34.12),
    school('Near High School', 'high', 40),
  ],
  zhvi: {
    asOf: '2026-09-30',
    metro: {
      name: 'Metro Atlanta',
      series: years(
        2016,
        [200, 210, 220, 230, 260, 320, 380, 385, 390, 380, 376].map((k) => k * 1000),
      ),
    },
    cities: [
      {
        city: 'Alpharetta',
        county: 'Fulton',
        metroAtlanta: true,
        series: years(
          2016,
          [400, 420, 440, 450, 440, 550, 680, 700, 710, 712, 711].map((k) => k * 1000),
        ),
      },
      {
        city: 'Cheaper',
        county: 'Cobb',
        metroAtlanta: true,
        series: years(
          2016,
          [100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 300].map((k) => k * 1000),
        ),
      },
      {
        city: 'Dahlonega',
        county: 'Lumpkin',
        metroAtlanta: false,
        series: years(
          2016,
          [150, 150, 160, 170, 180, 200, 250, 270, 300, 290, 280].map((k) => k * 1000),
        ),
      },
    ],
  },
  costs: new Map([
    [
      'fulton',
      {
        taxRatePct: { value: 1.02, estimated: true },
        electric: { value: 150, estimated: false },
        trash: { value: 30, estimated: true },
      },
    ],
  ]),
  events: new Map([
    [
      'alpharetta',
      {
        source: 'Awesome Alpharetta',
        events: [{ date: '2026-11-21', title: 'Tree lighting', where: 'Downtown' }],
      },
    ],
  ]),
  asOf: '2026-11-15',
};
const ctx = buildContext(inputs);
const profile = buildProfile(subject, ctx);

describe('buildProfile', () => {
  it('fits the schema the page reads', () => {
    const parsed = communityProfileSchema.safeParse(profile);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  });

  it('ranks the nearest school at each level against every school of that level', () => {
    const rows = profile?.ranks?.rows.filter((r) => r.group === 'Schools');
    expect(rows?.map((r) => [r.label, r.note, r.rank, r.of])).toEqual([
      ['Elementary', 'Near', '#2', 'of 100 in GA'],
      ['Middle', 'Near', '#2', 'of 2 in GA'],
      ['High', 'Near', '#2', 'of 2 in GA'],
    ]);
    expect(profile?.ranks?.note).toMatch(/not an attendance zone/);
  });

  it("prefers a school the community's own list names over a nearer one", () => {
    const listed = buildProfile({ ...subject, schoolNames: ['Listed High'] }, ctx);
    const high = listed?.ranks?.rows.find((r) => r.label === 'High');
    expect([high?.note, high?.rank]).toEqual(['Listed', '#1']);
  });

  describe('where its listings name schools', () => {
    const sold = (schools: NonNullable<SoldFacts['schools']>) =>
      buildContext({
        ...inputs,
        sold: new Map([
          [
            'windward',
            {
              sales: 0,
              from: '2024-12-01',
              kindShare: { house: 0, townhome: 0, condo: 0 },
              built: null,
              sqft: null,
              lotAcres: null,
              duesMonthly: null,
              amenityShare: {},
              price: null,
              schools,
            },
          ],
        ]),
      });

    it('ranks the school the listings name, not the nearest', () => {
      const named = buildProfile(
        subject,
        sold({
          elementary: [{ name: 'Far', listings: 30 }],
          high: [{ name: 'Listed - Fulton', listings: 28 }],
        }),
      );
      const rows = named?.ranks?.rows.filter((r) => r.group === 'Schools');
      // No middle row: the listings name none, and the nearest would be a guess.
      expect(rows?.map((r) => [r.label, r.note, r.rank])).toEqual([
        ['Elementary', 'Far', '#1'],
        ['High', 'Listed', '#1'],
      ]);
      expect(named?.ranks?.note).toMatch(/its listings name/);
      expect(named?.sources.map((x) => x.name)).toContain('First Multiple Listing Service (FMLS)');
      expect(named?.links?.map((l) => l.label)).toEqual(
        expect.arrayContaining(['Far ES', 'Listed HS']),
      );
    });

    it('keeps every school of a level two serve, and says which is the best', () => {
      const named = buildProfile(
        subject,
        sold({
          elementary: [
            { name: 'Near', listings: 30 },
            { name: 'Far', listings: 12 },
          ],
        }),
      );
      const parsed = communityProfileSchema.safeParse(named);
      expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
      expect(named?.ranks?.rows.find((r) => r.label === 'Elementary')).toMatchObject({
        note: 'two serve it',
        rank: '#1 · #2',
        tile: '#1–2',
      });
      expect(named?.ranks?.schools?.map((x) => x.name)).toEqual([
        'Far ES · Top 1%',
        'Near ES · Top 2%',
      ]);
    });

    it('falls back to the nearest when no named school has a score', () => {
      const named = buildProfile(subject, sold({ high: [{ name: 'Unscored New', listings: 9 }] }));
      expect(named?.ranks?.note).toMatch(/not an attendance zone/);
      expect(named?.ranks?.rows.filter((r) => r.group === 'Schools')).toHaveLength(3);
    });
  });

  it('never takes a charter, a magnet or another district for the nearest school', () => {
    const near = (over: Partial<BuildSchool>) =>
      buildProfile(
        { ...subject, lat: 34.05 },
        buildContext({
          ...inputs,
          schools: [
            ...inputs.schools,
            { ...school('Closest High School', 'high', 90, 34.05), ...over },
          ],
        }),
      )?.ranks?.rows.find((r) => r.label === 'High')?.note;
    expect(near({})).toBe('Closest');
    expect(near({ choice: true })).toBe('Near');
    expect(near({ district: 'Forsyth County' })).toBe('Near');
    expect(near({ district: 'Fulton County' })).toBe('Closest');
  });

  it('ranks the city against metro cities only, and the community against its city', () => {
    const rows = profile?.ranks?.rows ?? [];
    expect(rows.find((r) => r.label === 'Home value')).toMatchObject({
      note: '$711K',
      rank: '#1',
      of: 'of 2 metro cities',
      tile: '#1',
    });
    expect(rows.find((r) => r.label === 'Size')).toMatchObject({
      note: '4,589 on Nextdoor',
      rank: '#1',
      of: 'of 40 in city',
    });
    const outside = buildProfile(community(50, { city: 'Dahlonega', county: 'Lumpkin' }), ctx);
    expect(outside?.ranks?.rows.some((r) => r.group === 'Homes')).toBe(false);
    expect(outside?.homeValue?.area).toBe('Dahlonega');
  });

  it('draws the city against the metro, and says how it moved', () => {
    expect(profile?.homeValue).toMatchObject({
      area: 'Alpharetta',
      display: '$711K',
      change: '+62% since 2020',
      headline: 'Up 62% since 2020. Flat since 2024.',
      baseline: 'Metro Atlanta',
    });
    expect(profile?.homeValue?.series).toHaveLength(11);
    expect(profile?.homeValue?.series[0]).toEqual({ year: 2016, value: 400000, baseline: 200000 });
  });

  it('prices a month of holding from the county, and marks what is estimated', () => {
    expect(profile?.homeValue?.holding).toEqual({
      display: '≈ $780',
      basis: 'a month to hold the typical Alpharetta home, before mortgage and HOA',
      rows: [
        { label: 'Property tax', usd: 604, note: 'est. 1.02%' },
        { label: 'Electricity', usd: 150 },
        { label: 'Trash', usd: 30, note: 'est.' },
      ],
    });
    const noCounty = buildProfile({ ...subject, county: 'Nowhere' }, ctx);
    expect(noCounty?.homeValue?.holding).toBeUndefined();
  });

  it('charts only words about the place, rarest first', () => {
    expect(profile?.words).toEqual({
      lead: 'Convenient',
      leadNote: '1 in 40 communities say it',
      scope: '40 Alpharetta communities',
      rows: [
        { word: 'Convenient', pct: 3 },
        { word: 'Quiet', pct: 3 },
        { word: 'Peaceful', pct: 100 },
      ],
    });
    const peopleWords = buildProfile(
      { ...subject, attributes: ['Family Friendly', 'Safe', 'Kids', 'Nice'] },
      ctx,
    );
    expect(peopleWords?.words).toBeUndefined();
  });

  it('leads with what is specific to the community, and says nothing of its schools', () => {
    // The schools tile under the verdict names each school and its standing;
    // a line above it saying "Top-5% elementary nearby" said it twice.
    expect(profile?.verdict).toEqual({
      good: ['Residents say “Convenient”'],
      watch: ['Big: 4,589 neighbours'],
    });
    const plain = buildProfile(community(7), ctx);
    expect(plain?.verdict.watch).toEqual([]);
    expect(JSON.stringify(plain?.verdict)).not.toMatch(/Values|bottom|low|school|elementary/i);
  });

  it('says how far each school is', () => {
    const rows = profile?.ranks?.rows.filter((r) => r.group === 'Schools') ?? [];
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.distance).toMatch(/^\d+(\.\d)? mi$/);
    // A value or a size is not a place, so it has no distance.
    expect(profile?.ranks?.rows.find((r) => r.group === 'Homes')?.distance).toBeUndefined();
  });

  it('states safety as facts about the place, and only where they were looked up', () => {
    expect(profile?.safety).toBeUndefined();
    const looked = buildProfile(
      subject,
      buildContext({
        ...inputs,
        safety: new Map([
          [
            'windward',
            {
              hospital: { name: 'Northside Hospital Forsyth', miles: 2.44 },
              fire: { name: 'Fire Station #1', miles: 0.9 },
              flood: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD', sfha: false },
            },
          ],
        ]),
      }),
    );
    expect(looked?.safety?.rows).toEqual([
      { label: 'Hospital', name: 'Northside Hospital Forsyth', note: '2.4 mi' },
      { label: 'Fire station', name: 'Fire Station #1', note: '0.9 mi' },
      { label: 'Flood zone', name: 'Minimal flood hazard', note: 'Zone X' },
    ]);
    expect(looked?.sources.map((s) => s.name)).toEqual(
      expect.arrayContaining(['FEMA National Flood Hazard Layer', 'OpenStreetMap']),
    );
    expect(communityProfileSchema.safeParse(looked).success).toBe(true);
    // FEMA's 1%-a-year floodplain at the one point read is said of a part.
    const wet = buildProfile(
      subject,
      buildContext({
        ...inputs,
        safety: new Map([['windward', { flood: { zone: 'AE', subtype: '', sfha: true } }]]),
      }),
    );
    expect(wet?.safety?.rows).toEqual([
      { label: 'Flood zone', name: 'Part is in a flood zone', note: 'Zone AE' },
    ]);
  });

  it("estimates a home's worth from the county's appraisals, where they were read", () => {
    expect(profile?.estimate).toBeUndefined();
    const valued = (facts: { county: string; homes: number; median: number; taxYear?: number }) =>
      buildProfile(subject, buildContext({ ...inputs, values: new Map([['windward', facts]]) }));

    // A current file is printed as it is, to $10K.
    const gwinnett = valued({ county: 'Gwinnett', homes: 393, median: 1_215_000 });
    expect(gwinnett?.estimate).toEqual({
      display: '$1.2M',
      label: 'est. home value',
      basis: 'Median county appraisal of 393 homes',
    });
    expect(gwinnett?.sources.map((s) => s.name)).toContain('Gwinnett County tax assessor');
    expect(communityProfileSchema.safeParse(gwinnett).success).toBe(true);
    expect(
      valued({ county: 'Forsyth', homes: 110, median: 674_650, taxYear: 2026 })?.estimate,
    ).toEqual({
      display: '$670K',
      label: 'est. home value',
      basis: 'Median 2026 county appraisal of 110 homes',
    });

    // Fulton's file is three years behind the market, and is scaled to it.
    const fulton = valued({ county: 'Fulton', homes: 1395, median: 545_400, taxYear: 2023 });
    expect(fulton?.estimate).toEqual({
      display: '$910K',
      label: 'est. home value',
      basis: 'Median 2023 county appraisal of 1,395 homes, scaled to recent sale prices',
    });
    expect(communityProfileSchema.safeParse(fulton).success).toBe(true);

    // A handful of lots is not a community's value.
    const few = valued({ county: 'Fulton', homes: 9, median: 1_008_600, taxYear: 2023 });
    expect(few?.estimate).toBeUndefined();
    expect(few?.sources.map((s) => s.name)).not.toContain('Fulton County tax assessor');
  });

  it('carries the researched facts and the nearest places where there are any', () => {
    expect(profile?.facts).toBeUndefined();
    expect(profile?.nearest).toBeUndefined();
    const lake = {
      line: 'Private 200-acre lake',
      why: 'Homeowners can sail, kayak and fish on the lake.',
      source: 'https://example-hoa.org/lake',
    };
    const found = buildProfile(
      subject,
      buildContext({
        ...inputs,
        facts: new Map([['windward', { good: [lake], watch: [] }]]),
        nearest: new Map([
          ['windward', [{ kind: 'groceries' as const, name: "Trader Joe's", miles: 1.4 }]],
        ]),
      }),
    );
    expect(found?.facts).toEqual({ good: [lake], watch: [] });
    expect(found?.nearest).toEqual([{ kind: 'groceries', name: "Trader Joe's", miles: 1.4 }]);
    expect(found?.sources.map((s) => s.name)).toContain(
      "The association's own pages and Percho research",
    );
    expect(communityProfileSchema.safeParse(found).success).toBe(true);
    // Two empty lists are no block, and no place found is no block.
    const none = buildProfile(
      subject,
      buildContext({
        ...inputs,
        facts: new Map([['windward', { good: [], watch: [] }]]),
        nearest: new Map([['windward', []]]),
      }),
    );
    expect(none?.facts).toBeUndefined();
    expect(none?.nearest).toBeUndefined();
  });

  it('states the drive to the highway where it was measured', () => {
    expect(profile?.highway).toBeUndefined();
    const measured = buildProfile(
      subject,
      buildContext({
        ...inputs,
        highways: new Map([['windward', { road: 'GA-400', minutes: 2.8, miles: 0.94 }]]),
      }),
    );
    expect(measured?.highway).toEqual({
      display: '3 min',
      label: 'to GA-400',
      basis: 'Drive to the nearest GA-400 on-ramp, 0.9 mi, without traffic',
    });
    // OpenStreetMap is named once, with or without the safety block beside it.
    expect(measured?.sources.filter((s) => s.name === 'OpenStreetMap')).toHaveLength(1);
    expect(communityProfileSchema.safeParse(measured).success).toBe(true);
    // Half a minute is still a minute's drive.
    const next = buildProfile(
      subject,
      buildContext({
        ...inputs,
        highways: new Map([['windward', { road: 'I-85', minutes: 0.3, miles: 0.1 }]]),
      }),
    );
    expect(next?.highway?.display).toBe('1 min');
  });

  it('states the drive to each place of work, in whole minutes, rush no quicker than off-peak', () => {
    expect(profile?.commute).toBeUndefined();
    const measured = buildProfile(
      subject,
      buildContext({
        ...inputs,
        commutes: new Map([
          [
            'windward',
            {
              asOf: '2026-12-21',
              to: {
                downtown: { offPeak: 47.6, rush: 69.2 },
                perimeter: { offPeak: 28, rush: 27.4 },
                airport: { offPeak: 0, rush: 0 },
              },
            },
          ],
        ]),
      }),
    );
    expect(measured?.commute).toEqual({
      asOf: '2026-12-21',
      to: { downtown: { offPeak: 48, rush: 69 }, perimeter: { offPeak: 28, rush: 28 } },
    });
    expect(measured?.sources.map((s) => s.name)).toContain('OpenStreetMap');
    expect(communityProfileSchema.safeParse(measured).success).toBe(true);
    // Nothing that is a drive, no block.
    const none = buildProfile(
      subject,
      buildContext({
        ...inputs,
        commutes: new Map([['windward', { asOf: '2026-12-21', to: {} }]]),
      }),
    );
    expect(none?.commute).toBeUndefined();
  });

  it('says what the homes sold there are, where the sales were counted', () => {
    expect(profile?.homeFacts).toBeUndefined();
    const counted = buildProfile(
      subject,
      buildContext({
        ...inputs,
        sold: new Map([
          [
            'windward',
            {
              sales: 130,
              from: '2024-12-01',
              kindShare: { house: 0.5, townhome: 0.4, condo: 0.1 },
              built: { lo: 1986, mid: 1996, hi: 2000 },
              sqft: { lo: 2524, mid: 3914, hi: 7346 },
              lotAcres: { lo: 0.21, mid: 0.41, hi: 0.78 },
              duesMonthly: { lo: 60, mid: 81, hi: 110 },
              amenityShare: { pool: 0.9, tennis: 0.5, golf: 0.49, lake: 0.6 },
              price: { lo: 450_000, mid: 620_000, hi: 900_000, basis: 'sold', count: 130 },
            },
          ],
        ]),
      }),
    );
    expect(counted?.homeFacts).toEqual({
      sales: 130,
      since: '2024-12',
      // Two fifths of the sales make a kind the community's; a tenth does not.
      kinds: ['house', 'townhome'],
      built: { lo: 1986, mid: 1996, hi: 2000 },
      sqft: { lo: 2524, mid: 3914, hi: 7346 },
      lotAcres: { lo: 0.21, mid: 0.41, hi: 0.78 },
      duesMonthly: 81,
      // Named on half the listings or more.
      amenities: ['pool', 'tennis', 'lake'],
    });
    // A fee on fewer than half the sales — three condos among the houses — is
    // no dues to speak of (phase1103); half or more, the fee-payers' middle.
    const duesOn = (listed: number) =>
      buildProfile(
        subject,
        buildContext({
          ...inputs,
          sold: new Map([
            [
              'windward',
              {
                sales: 130,
                from: '2024-12-01',
                kindShare: { house: 1, townhome: 0, condo: 0 },
                built: { lo: 1986, mid: 1996, hi: 2000 },
                sqft: null,
                lotAcres: null,
                duesMonthly: { lo: 300, mid: 550, hi: 700, sales: listed },
                amenityShare: {},
                price: { lo: 450_000, mid: 620_000, hi: 900_000, basis: 'sold', count: 130 },
              },
            ],
          ]),
        }),
      )?.homeFacts?.duesMonthly;
    expect(duesOn(3)).toBeUndefined();
    expect(duesOn(64)).toBeUndefined();
    expect(duesOn(65)).toBe(550);
    // Seven houses and three townhouses sold is a community of houses.
    const mostly = buildProfile(
      subject,
      buildContext({
        ...inputs,
        sold: new Map([
          [
            'windward',
            {
              sales: 10,
              from: '2024-12-01',
              kindShare: { house: 0.7, townhome: 0.3, condo: 0 },
              built: null,
              sqft: null,
              lotAcres: null,
              duesMonthly: null,
              amenityShare: {},
              price: null,
            },
          ],
        ]),
      }),
    );
    expect(mostly?.homeFacts?.kinds).toEqual(['house']);
    expect(mostly?.priceRange).toBeUndefined();
    expect(counted?.priceRange).toEqual({
      lo: 450_000,
      mid: 620_000,
      hi: 900_000,
      basis: 'sold',
      count: 130,
    });
    expect(counted?.sources.some((s) => /FMLS/.test(s.name))).toBe(true);
    expect(communityProfileSchema.safeParse(counted).success).toBe(true);
  });

  it("carries its city's middle sale where it has too few sales of its own (phase1101)", () => {
    const withCity = (sold?: 'sold' | 'asking') =>
      buildProfile(
        subject,
        buildContext({
          ...inputs,
          cityPrices: new Map([[subject.city?.toLowerCase() ?? '', { mid: 820_000, sales: 1900 }]]),
          ...(sold
            ? {
                sold: new Map([
                  [
                    'windward',
                    {
                      sales: 40,
                      from: '2024-12-01',
                      kindShare: { house: 1, townhome: 0, condo: 0 },
                      built: null,
                      sqft: null,
                      lotAcres: null,
                      duesMonthly: null,
                      amenityShare: {},
                      price: { lo: 1, mid: 2, hi: 3, basis: sold, count: 40 },
                    },
                  ],
                ]),
              }
            : {}),
        }),
      );
    // Its own sales: no need of the city's.
    expect(withCity('sold')?.cityPrice).toBeUndefined();
    // Only homes for sale, or nothing counted: the city's.
    expect(withCity('asking')?.cityPrice).toEqual({
      city: subject.city,
      mid: 820_000,
      sales: 1900,
    });
    expect(withCity()?.cityPrice).toEqual({ city: subject.city, mid: 820_000, sales: 1900 });
    expect(communityProfileSchema.safeParse(withCity()).success).toBe(true);
  });

  it('says the bedrooms, and what half the homes sold have', () => {
    const counted = buildProfile(
      subject,
      buildContext({
        ...inputs,
        sold: new Map([
          [
            'windward',
            {
              sales: 40,
              from: '2024-12-01',
              kindShare: { house: 1, townhome: 0, condo: 0 },
              built: null,
              sqft: null,
              lotAcres: null,
              duesMonthly: null,
              amenityShare: { fitness: 0.7, trails: 0.5, dogpark: 0.2 },
              beds: { lo: 4, mid: 5, hi: 6 },
              featureShare: { mainBedroom: 0.5, basement: 0.9, garage3: 0.49 },
              price: null,
            },
          ],
        ]),
      }),
    );
    expect(counted?.homeFacts?.beds).toEqual({ lo: 4, mid: 5, hi: 6 });
    expect(counted?.homeFacts?.features).toEqual(['mainBedroom', 'basement']);
    expect(counted?.homeFacts?.amenities).toEqual(['fitness', 'trails']);
    expect(communityProfileSchema.safeParse(counted).success).toBe(true);
  });

  it('carries a price range alone where no home sold', () => {
    const listed = buildProfile(
      subject,
      buildContext({
        ...inputs,
        sold: new Map([
          [
            'windward',
            {
              sales: 0,
              from: '2024-12-01',
              kindShare: { house: 0, townhome: 0, condo: 0 },
              built: null,
              sqft: null,
              lotAcres: null,
              duesMonthly: null,
              amenityShare: {},
              price: { lo: 600_000, mid: 650_000, hi: 700_000, basis: 'asking', count: 3 },
            },
          ],
        ]),
      }),
    );
    expect(listed?.homeFacts).toBeUndefined();
    expect(listed?.priceRange?.basis).toBe('asking');
    expect(listed?.sources.some((s) => /FMLS/.test(s.name))).toBe(true);
    expect(communityProfileSchema.safeParse(listed).success).toBe(true);
  });

  it("links the community's own pages, https only, and carries its city's events", () => {
    expect(profile?.links?.slice(0, 2)).toEqual([
      { group: 'Community', label: 'Website', url: 'https://example.org/' },
      { group: 'Community', label: 'Nextdoor', url: 'https://nextdoor.com/neighborhood/c0/' },
    ]);
    const http = buildProfile({ ...subject, website: 'http://example.org' }, ctx)?.links ?? [];
    expect(http.map((l) => l.label)).not.toContain('Website');
  });

  it('adds search links for a named community, and its nearby schools on GreatSchools', () => {
    const named = buildProfile(
      { ...subject, name: 'Wild Timber', city: 'Sugar Hill', builder: 'The Providence Group' },
      ctx,
    );
    const links = named?.links ?? [];
    expect(links.map((l) => l.label)).toEqual([
      'Providence Group',
      'Nextdoor',
      'Reddit',
      'Google Maps',
      'YouTube',
      'Facebook groups',
      'Local news',
      'Homes on Zillow',
      'Redfin',
      'Trulia',
      'Homes.com',
      'Realtor.com',
      'Property records',
      'GreatSchools',
      'Niche',
      'Near ES',
      'Near MS',
      'Near HS',
      'School district',
      'School zones',
      'Crime map',
      'FEMA flood map',
      'City of Sugar Hill',
      'Fulton County',
      'Walk Score',
      'Street View',
      'To downtown ATL',
      'To ATL airport',
      'Restaurants',
      'Groceries',
    ]);
    const at = (label: string) => links.find((l) => l.label === label)?.url;
    expect(at('Realtor.com')).toBe(
      'https://www.realtor.com/realestateandhomes-search/Sugar-Hill_GA',
    );
    // The district's own lookup, since the schools above are the nearby ones.
    expect(at('School zones')).toBe('https://www4.fultonschools.org/webmaps/address/');
    expect(at('Street View')).toBe(
      'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=34.07,-84.25',
    );
    expect(at('To ATL airport')).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=34.07,-84.25&destination=Hartsfield-Jackson%20Atlanta%20International%20Airport',
    );
    expect(at('GreatSchools')).toBe('https://www.greatschools.org/georgia/sugar-hill/');
    expect(at('Niche')).toBe(
      'https://www.niche.com/k12/search/best-public-schools/c/fulton-county-ga/',
    );
    // Redfin by its own city id; Trulia and Homes.com by the city's name.
    expect(at('Redfin')).toBe('https://www.redfin.com/city/18846/GA/Sugar-Hill');
    expect(at('Trulia')).toBe('https://www.trulia.com/GA/Sugar_Hill/');
    expect(at('Homes.com')).toBe('https://www.homes.com/sugar-hill-ga/');
    expect(at('YouTube')).toBe(
      'https://www.youtube.com/results?search_query=Wild%20Timber%20Sugar%20Hill%20GA',
    );
    expect(at('Walk Score')).toBe('https://www.walkscore.com/score/loc/lat=34.07/lng=-84.25');
    // Every link sits under a heading the page draws.
    expect([...new Set(links.map((l) => l.group))]).toEqual([
      'Community',
      'Homes',
      'Schools',
      'Safety',
      'City',
      'Nearby',
    ]);
    // Crime is a link out to the agencies' own map, never a figure here; the
    // flood map opens on the community's own point.
    expect(at('Crime map')).toBe('https://communitycrimemap.com/?address=Sugar%20Hill%2C%20GA');
    expect(at('FEMA flood map')).toContain('center=-84.25,34.07&level=15');
    expect(at('City of Sugar Hill')).toBe('https://cityofsugarhill.com/');
    expect(links[3]?.url).toBe(
      'https://www.google.com/maps/search/?api=1&query=Wild%20Timber%2C%20Sugar%20Hill%2C%20GA',
    );
    expect(at('Homes on Zillow')).toBe(
      'https://www.zillow.com/homes/Wild-Timber-Sugar-Hill-GA_rb/',
    );
    expect(at('Near ES')).toContain('greatschools.org/search/search.page?q=Near%20Elementary');
    expect(communityProfileSchema.safeParse(named).success).toBe(true);
    expect(profile?.events).toHaveLength(1);
    expect(profile?.sources.map((s) => s.name)).toEqual([
      'Georgia Milestones',
      'Nextdoor',
      'Zillow Home Value Index',
      'U.S. Census Bureau, property tax',
      'Percho county estimates',
      'Awesome Alpharetta',
    ]);
  });

  it('links the pages looked up for a city and a county the tables have no row for (phase1499)', () => {
    const away = { ...subject, name: 'Mill Run', city: 'Milltown', county: 'Mill' };
    const redfin = 'https://www.redfin.com/city/777/GA/Milltown';
    const found = {
      cities: new Map([
        [
          'milltown',
          {
            redfin,
            site: 'https://milltownga.gov/',
            district: 'https://milltown.k12.ga.us/',
          },
        ],
      ]),
      counties: new Map([
        [
          'mill',
          {
            site: 'https://mill.gov/',
            assessor: 'https://mill.gov/tax',
            district: 'https://mill.k12.ga.us/',
          },
        ],
      ]),
    };
    const links = (foundLinks?: typeof found) => {
      const built = buildProfile(away, buildContext({ ...ctx.inputs, foundLinks }))?.links ?? [];
      return (label: string) => built.find((l) => l.label === label)?.url;
    };
    const without = links();
    const all = [
      'Redfin',
      'Trulia',
      'Homes.com',
      'Realtor.com',
      'Property records',
      'School district',
      'City of Milltown',
      'Mill County',
    ];
    expect(all.filter((label) => without(label))).toEqual([]);
    const at = links(found);
    expect(all.filter((label) => !at(label))).toEqual([]);
    expect(at('Redfin')).toBe(redfin);
    expect(at('Trulia')).toBe('https://www.trulia.com/GA/Milltown/');
    expect(at('Property records')).toBe('https://mill.gov/tax');
    // The county's: an address in the city's name can be outside the city.
    expect(at('School district')).toBe('https://mill.k12.ga.us/');
  });

  it('says nothing about a community it knows nothing about', () => {
    const blank = community(60, {
      city: null,
      lat: null,
      lng: null,
      attributes: null,
      residents_count: null,
    });
    expect(buildProfile(blank, ctx)).toBeNull();
  });
});

describe('mergeProfile', () => {
  it('lays research over computation block by block, and names every source', () => {
    const merged = mergeProfile(profile, {
      verdict: { good: ['Private 200-acre lake'], watch: [] },
      sources: [{ name: 'Windward Community Services Association' }, { name: 'Nextdoor' }],
    });
    expect(merged?.verdict.good).toEqual(['Private 200-acre lake']);
    expect(merged?.ranks).toEqual(profile?.ranks);
    expect(merged?.sources.map((s) => s.name)).toEqual([
      'Windward Community Services Association',
      'Nextdoor',
      'Georgia Milestones',
      'Zillow Home Value Index',
      'U.S. Census Bureau, property tax',
      'Percho county estimates',
      'Awesome Alpharetta',
    ]);
    const withLinks = mergeProfile(profile, {
      links: [
        { label: 'Rules & dues', url: 'https://example.org/rules' },
        { label: 'Nextdoor', url: 'https://nextdoor.com/neighborhood/elsewhere/' },
      ],
    });
    // Researched first, then the computed ones it does not repeat by label.
    expect(withLinks?.links?.map((l) => l.label)).toEqual([
      'Rules & dues',
      'Nextdoor',
      'Website',
      'Redfin',
      'Trulia',
      'Homes.com',
      'Realtor.com',
      'Property records',
      'GreatSchools',
      'Niche',
      'Near ES',
      'Near MS',
      'Near HS',
      'School district',
      'School zones',
      'Crime map',
      'FEMA flood map',
      'City of Alpharetta',
      'Fulton County',
      'Walk Score',
      'Street View',
      'To downtown ATL',
      'To ATL airport',
      'Restaurants',
      'Groceries',
    ]);
    expect(mergeProfile(profile, null)).toBe(profile);
    expect(mergeProfile(null, { links: [] })).toBeNull();
  });
});

describe('small things', () => {
  it('measures miles and prints money short', () => {
    expect(milesBetween(34, -84, 34, -84)).toBe(0);
    expect(milesBetween(34, -84, 35, -84)).toBeCloseTo(69.1, 0);
    expect(usdShort(747000)).toBe('$747K');
    expect(usdShort(1538135)).toBe('$1.5M');
  });
});
