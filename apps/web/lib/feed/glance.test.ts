import type { CommunityProfile } from '@percho/shared/community-profile';
import { dollarsOf } from '@percho/shared/glance';
import { describe, expect, it } from 'vitest';
import { cityGlance, communityGlance } from './glance';

const school = (label: string, rank: string, of: string, percentile: number) => ({
  group: 'Schools',
  label,
  rank,
  of,
  percentile,
});

/** Windward's researched profile, the parts a glance reads. */
const windward = {
  asOf: '2026-11-15',
  verdict: { good: [], watch: [] },
  ranks: {
    rows: [
      school('Elementary', '#3 · #6', 'of 1,220 in GA', 99.6),
      school('Middle', '#7', 'of 472 in GA', 98.7),
      school('High', '#31', 'of 443 in GA', 93.2),
      { group: 'Homes', label: 'Home value', rank: '#7', of: 'of 203 metro ZIPs', percentile: 97 },
    ],
  },
  homeValue: {
    area: 'ZIP 30005',
    display: '$747K',
    change: '+60% since 2020',
    headline: 'Up 60% since 2020.',
    baseline: 'Metro Atlanta',
    series: [],
  },
} as unknown as CommunityProfile;

const at = { lat: 34.097563, lng: -84.238572 };

describe('communityGlance', () => {
  it('names the place and prints the three figures the Explore page holds', () => {
    expect(
      communityGlance({
        city: 'Alpharetta',
        state: 'GA',
        county: 'Fulton',
        ...at,
        profile: windward,
      }),
    ).toMatchObject({
      // The city as an address writes it, then the county.
      place: { lead: 'Alpharetta, GA', rest: 'Fulton County' },
      cells: [
        { value: '$747K', label: 'median price', topic: 'potential' },
        // Each level as the Explore tile rounds it — #6 of 1,220 is 1%, #7 of
        // 472 is 2%, #31 of 443 is 7% — and the figure is the best of the
        // three as a word (phase1100; it was "A+"), over a plain one.
        { value: 'Top-rated', label: 'schools', topic: 'schools' },
      ],
    });
  });

  it("leads with the community's own estimate over its area's typical value", () => {
    const estimated = {
      ...windward,
      estimate: {
        display: '$910K',
        label: 'est. home value',
        basis: 'Median 2023 county appraisal of 1,395 homes, scaled to recent sale prices',
      },
    };
    // Under the one word every card's price has (phase1110.5: 「全部都用median price」).
    expect(communityGlance({ city: 'Alpharetta', profile: estimated })?.cells[0]).toEqual({
      value: '$910K',
      label: 'median price',
      topic: 'potential',
    });
    // An estimate alone is enough: a new community's city may have no series.
    const { homeValue: _, ...newBuild } = estimated;
    expect(communityGlance({ city: 'Alpharetta', profile: newBuild })?.cells[0]?.value).toBe(
      '$910K',
    );
  });

  it('says when its homes were built, and nothing of the highway (phase1096)', () => {
    const counted = {
      ...windward,
      highway: {
        display: '3 min',
        label: 'to GA-400',
        basis: 'Drive to the nearest GA-400 on-ramp, 0.9 mi, without traffic',
      },
      homeFacts: {
        sales: 130,
        since: '2024-12',
        kinds: ['house'],
        built: { lo: 1986, mid: 1996, hi: 2000 },
        amenities: [],
      },
    } as CommunityProfile;
    const glance = communityGlance({ city: 'Alpharetta', ...at, profile: counted });
    expect(glance?.cells[1]).toEqual({ value: '1996', label: 'year built' });
    expect(glance?.named?.[1]).toEqual({ value: '1996', label: 'year built' });
    // No count of its sales: two figures, not the highway in the third.
    expect(communityGlance({ city: 'Alpharetta', ...at, profile: windward })?.cells).toHaveLength(
      2,
    );
  });

  it('says what the association asks a month, to the $5, and $0 where the homes pay none (phase1103)', () => {
    const facts = {
      sales: 130,
      since: '2024-12',
      kinds: ['house'],
      built: { lo: 1986, mid: 1996, hi: 2000 },
      amenities: [],
    };
    const paying = { ...windward, homeFacts: { ...facts, duesMonthly: 124 } } as CommunityProfile;
    const glance = communityGlance({ city: 'Alpharetta', ...at, profile: paying });
    // Price, year built, HOA fee, schools — the schools last (phase1106).
    expect(glance?.cells.map((cell) => cell.label)).toEqual([
      expect.any(String),
      'year built',
      'HOA fee',
      'schools',
    ]);
    expect(glance?.cells[2]).toEqual({ value: '$125/mo', label: 'HOA fee' });
    expect(glance?.named?.[2]).toEqual({ value: '$125/mo', label: 'HOA fee' });
    const none = { ...windward, homeFacts: facts } as CommunityProfile;
    expect(communityGlance({ city: 'Alpharetta', ...at, profile: none })?.cells[2]).toEqual({
      value: '$0/mo',
      label: 'HOA fee',
    });
    // Fewer than five sales that name no fee are not a place without one (phase1574).
    const few = { ...windward, homeFacts: { ...facts, sales: 4 } } as CommunityProfile;
    const labels = communityGlance({ city: 'Alpharetta', ...at, profile: few })?.cells;
    expect(labels?.map((cell) => cell.label)).not.toContain('HOA fee');
    // Not a price to a phone that reads the first "$" figure as one.
    expect(dollarsOf('$125/mo')).toBeNull();
  });

  it("prints a place's own figure in the schools slot, when it has one", () => {
    const island = {
      ...windward,
      feature: { display: '3 mi', label: 'of beach', basis: 'Atlantic beachfront on the island' },
    };
    expect(communityGlance({ city: 'Fripp Island', ...at, profile: island })?.cells[1]).toEqual({
      value: '3 mi',
      label: 'of beach',
    });
  });

  it('says a community is age-restricted where its schools would stand', () => {
    const soleil = {
      ...windward,
      age: {
        min: 55,
        rule: "We're not just another 55+ community.",
        source: 'https://www.soleilatlaurelcanyon.com/',
      },
    };
    const cells = communityGlance({ city: 'Canton', ...at, profile: soleil })?.cells ?? [];
    expect(cells.at(-1)).toEqual({ value: '55+', label: 'age-restricted' });
    expect(cells.some((c) => c.label === 'schools')).toBe(false);
  });

  it('leaves out what it has no figure for', () => {
    const glance = communityGlance({ city: 'Duluth', county: null, profile: null });
    expect(glance).toEqual({ place: { lead: 'Duluth' }, cells: [], named: [] });
  });

  it('prints one school as it stands, in the singular', () => {
    const one = { ...windward, ranks: { rows: [school('High', '#31', 'of 443 in GA', 93.2)] } };
    expect(communityGlance({ city: 'Alpharetta', profile: one })?.cells[1]).toEqual({
      value: 'Excellent',
      label: 'schools',
      topic: 'schools',
    });
  });

  it('gives no word past the top half — the standing as a share, as before', () => {
    const rows = [
      school('Elementary', '#800', 'of 1,220 in GA', 34.4),
      school('High', '#270', 'of 443 in GA', 39),
    ];
    const lower = { ...windward, ranks: { rows } };
    expect(communityGlance({ city: 'Alpharetta', profile: lower })?.cells[1]).toEqual({
      value: 'Top 61%',
      label: 'best school',
      topic: 'schools',
    });
  });

  it('says no distance for a place that is downtown', () => {
    const glance = communityGlance({ city: 'Atlanta', lat: 33.757, lng: -84.39, profile: null });
    expect(glance?.cells).toEqual([]);
  });

  it('is nothing without a city to lead with', () => {
    expect(communityGlance({ city: '', profile: windward })).toBeUndefined();
  });
});

type CityProfile = NonNullable<Parameters<typeof cityGlance>[0]['profile']>;

const compareRow = (label: string, value: number) => ({
  label,
  city: { value, display: `$${value.toLocaleString('en-US')}` },
  state: { value: 300000, display: '$300,000' },
  takeaway: '',
});

const graduation = (label: string, pct: number, baseline?: true) => ({
  label,
  pct,
  display: `${pct}%`,
  ...(baseline ? { baseline } : {}),
});

/** Cumming's page, the parts a glance reads; `over` swaps a part. */
function cityProfile(over: Partial<CityProfile> = {}): CityProfile {
  return {
    compare: {
      against: 'Georgia',
      rows: [
        compareRow('Median household income · county', 143784),
        compareRow('Median home value · county', 550400),
        compareRow('Median home value · inside the city', 382900),
      ],
      source: { name: 'U.S. Census Bureau' },
    },
    education: {
      schools: [],
      measure: 'Graduate in 4 years · class of 2026',
      rows: [graduation('Forsyth County Schools', 97.5), graduation('Georgia', 88.5, true)],
      note: 'All are Forsyth County Schools.',
    },
    gettingAround: [
      {
        label: 'Downtown Atlanta · 39 mi',
        value: '~52 min · 83 at rush',
        minutes: { min: 52, max: 83 },
      },
      { label: 'Hartsfield-Jackson · 47 mi', value: '56–86 min', minutes: { min: 56, max: 86 } },
    ],
    ...over,
  };
}

describe('cityGlance', () => {
  const place = { name: 'Cumming', state: 'GA', county: 'Forsyth', lat: 34.2073, lng: -84.1402 };

  it("says city then county, as a community's line does, and the figures the city's own page shows", () => {
    expect(cityGlance({ ...place, profile: cityProfile() })).toEqual({
      place: { lead: 'Cumming, GA', rest: 'Forsyth County' },
      cells: [
        // The page's first home value row, under the cards' one word (phase1110.5).
        { value: '$550K', label: 'median price', topic: 'cost' },
        // Between off-peak (52) and rush (83): one number, not the range —
        // and no miles beside it.
        { value: '68 min', label: 'to Atlanta', topic: 'convenience' },
        // "graduate in 4 years" until phase1113: a quarter of the row is too narrow.
        { value: '97.5%', label: 'grad rate', topic: 'schools' },
      ],
    });
  });

  it("prints a city's own median price over the census figure (phase1101)", () => {
    const census = cityGlance({ ...place, profile: cityProfile() });
    const sold = cityGlance({ ...place, profile: cityProfile(), price: { mid: 712_000 } });
    expect(sold?.cells[0]).toEqual({ value: '$712K', label: 'median price', topic: 'cost' });
    expect(sold?.cells.slice(1)).toEqual(census?.cells.slice(1));
  });

  it("names a city's own median plainly", () => {
    const alpharetta = cityProfile({
      compare: {
        ...cityProfile().compare,
        rows: [compareRow('Median home value', 649000)],
      },
    });
    expect(cityGlance({ ...place, profile: alpharetta })?.cells[0]).toEqual({
      value: '$649K',
      label: 'median price',
      topic: 'cost',
    });
  });

  it("keeps the plus of a home value in the Census's open top bracket", () => {
    const row = compareRow('Median home value', 2_000_001);
    const island = cityProfile({
      compare: {
        ...cityProfile().compare,
        rows: [{ ...row, city: { ...row.city, display: '$2,000,000+' } }],
      },
    });
    expect(cityGlance({ ...place, profile: island })?.cells[0]?.value).toBe('$2M+');
  });

  it('prints the highest of several high schools, as its page does', () => {
    const suwanee = cityProfile({
      education: {
        ...cityProfile().education,
        rows: [
          graduation('North Gwinnett HS', 97.4),
          graduation('Peachtree Ridge HS', 94.8),
          graduation('Gwinnett district', 85.4, true),
        ],
      },
    });
    expect(cityGlance({ ...place, profile: suwanee })?.cells.at(-1)).toEqual({
      value: '97.4%',
      // Said as the top one: it is not every school's.
      label: 'top grad rate',
      topic: 'schools',
    });
  });

  it("grades a city's schools by its typical one, over the graduation rate", () => {
    // Johns Creek's seventeen, as its page lists them.
    const shares = [1, 1, 1, 2, 3, 3, 3, 4, 4, 5, 5, 5, 5, 5, 6, 22, 41];
    const schools = shares.map((share) => ({ share }));
    expect(cityGlance({ ...place, profile: cityProfile(), schools })?.cells.at(-1)).toEqual({
      value: 'Top-rated',
      label: 'schools',
      topic: 'schools',
    });
    // Buford's thirteen: the middle one is in the top 14%.
    const buford = [6, 7, 7, 10, 10, 12, 14, 16, 18, 25, 29, 32, 47].map((share) => ({ share }));
    expect(cityGlance({ ...place, profile: cityProfile(), schools: buford })?.cells.at(-1)).toEqual(
      {
        value: 'Great',
        label: 'schools',
        topic: 'schools',
      },
    );
    // No scored school, or a typical one past the scale: the graduation rate.
    for (const none of [[], [{ share: 70 }]]) {
      expect(
        cityGlance({ ...place, profile: cityProfile(), schools: none })?.cells.at(-1)?.label,
      ).toBe('grad rate');
    }
  });

  it('gives the drive to the airport for a city on downtown, which is not measured to it', () => {
    const atlanta = cityProfile({ gettingAround: cityProfile().gettingAround.slice(1) });
    expect(cityGlance({ ...place, profile: atlanta })?.cells[1]).toEqual({
      value: '71 min',
      label: 'to airport',
      topic: 'convenience',
    });
  });

  it("names Seattle on a Washington city's card (phase1454)", () => {
    const bothell = cityProfile({
      gettingAround: [
        {
          label: 'Downtown Seattle · 18 mi',
          value: '~25 min · 45 at rush',
          minutes: { min: 25, max: 45 },
        },
        {
          label: 'Sea-Tac Airport · 29 mi',
          value: '~35 min · 60 at rush',
          minutes: { min: 35, max: 60 },
        },
      ],
    });
    expect(cityGlance({ ...place, state: 'WA', profile: bothell })?.cells[1]).toEqual({
      value: '35 min',
      label: 'to Seattle',
      topic: 'convenience',
    });
  });

  it('says how many people live there, and opens the Potential sheet; the schools last (phase1113)', () => {
    const cells = cityGlance({
      ...place,
      profile: cityProfile(),
      price: { mid: 600_000 },
      people: 198_591,
    })?.cells;
    expect(cells?.map((cell) => cell.label)).toEqual([
      'median price',
      'to Atlanta',
      'people',
      'grad rate',
    ]);
    expect(cells?.[2]).toEqual({ value: '199K', label: 'people', topic: 'potential' });
    expect(cityGlance({ ...place, profile: cityProfile(), people: 2_666 })?.cells[2]?.value).toBe(
      '2,666',
    );
    // No count, no fourth figure.
    expect(cityGlance({ ...place, profile: cityProfile() })?.cells).toHaveLength(3);
  });

  it('has two figures for a city whose page prices no home', () => {
    const bare = cityProfile({ compare: { ...cityProfile().compare, rows: [] } });
    expect(cityGlance({ ...place, profile: bare })?.cells).toHaveLength(2);
  });

  it('has the line and no figures for a city with no profile, and the city alone without a county', () => {
    expect(cityGlance({ ...place, profile: null })).toEqual({
      place: { lead: 'Cumming, GA', rest: 'Forsyth County' },
      cells: [],
    });
    expect(cityGlance({ name: 'Cumming', profile: null })?.place).toEqual({ lead: 'Cumming' });
  });
});

describe('communityGlance — the figures for a block that opens on the name', () => {
  const withHigh = (note: string) =>
    ({
      ...windward,
      priceRange: { lo: 689_900, mid: 900_000, hi: 1_900_000, basis: 'sold', count: 129 },
      ranks: {
        rows: windward.ranks?.rows.map((r) => (r.label === 'High' ? { ...r, note } : r)),
      },
    }) as unknown as CommunityProfile;

  it("prints one price, one way: its own median sale, else its city's (phase1101)", () => {
    const sold = {
      ...withHigh('Alpharetta HS'),
      estimate: { display: '$910K', label: 'est. home value', basis: 'x' },
      cityPrice: { city: 'Alpharetta', mid: 820_000, sales: 1900 },
    } as unknown as CommunityProfile;
    expect(communityGlance({ city: 'Alpharetta', profile: sold })?.cells[0]).toEqual({
      value: '$900K',
      label: 'median price',
      topic: 'potential',
    });
    // Only homes for sale, or nothing: the city's middle sale, under the same
    // word since phase1110.5 (「全部都用median price」; it was "city median price").
    const asking = {
      ...windward,
      priceRange: { lo: 500_000, mid: 640_000, hi: 700_000, basis: 'asking', count: 3 },
      cityPrice: { city: 'Alpharetta', mid: 820_000, sales: 1900 },
    } as unknown as CommunityProfile;
    expect(communityGlance({ city: 'Alpharetta', profile: asking })?.cells[0]).toEqual({
      value: '$820K',
      label: 'median price',
      topic: 'potential',
    });
    // No FMLS figure at all: the estimate, as before.
    const none = {
      ...windward,
      estimate: { display: '$910K', label: 'est. home value', basis: 'x' },
    };
    expect(communityGlance({ city: 'Alpharetta', profile: none })?.cells[0]?.value).toBe('$910K');
  });

  it('sends one list of figures under both names (phase1101)', () => {
    const glance = communityGlance({
      city: 'Alpharetta',
      ...at,
      profile: withHigh('Alpharetta HS'),
    });
    expect(glance?.named).toEqual(glance?.cells);
    expect(glance?.named?.[0]).toEqual({
      value: '$900K',
      label: 'median price',
      topic: 'potential',
    });
  });

  it('leaves the school and the drive as the other block prints them', () => {
    const glance = communityGlance({
      city: 'Alpharetta',
      state: 'GA',
      ...at,
      profile: withHigh('Alpharetta HS'),
    });
    expect(glance?.named?.slice(1)).toEqual(glance?.cells.slice(1));
    expect(glance?.named?.[1]).toEqual({ value: 'Top-rated', label: 'schools', topic: 'schools' });
  });
});
