import type { CommunityProfile } from '@percho/shared/community-profile';
import { describe, expect, it } from 'vitest';
import { cityGlance, communityGlance, fromDowntown } from './glance';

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

describe('fromDowntown', () => {
  it('measures a straight line and names the side of the city', () => {
    const windwardAt = fromDowntown(at);
    expect(Math.round(windwardAt.miles)).toBe(25);
    expect(windwardAt.side).toBe('north');
    // Buford sits up I-85, not up GA-400.
    expect(fromDowntown({ lat: 34.078223, lng: -83.955384 }).side).toBe('northeast');
    expect(fromDowntown({ lat: 33.45, lng: -84.39 }).side).toBe('south');
  });
});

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
        { value: '$747K', label: 'ZIP 30005 homes', topic: 'potential' },
        // Each level as the Explore tile rounds it — #6 of 1,220 is 1%, #7 of
        // 472 is 2%, #31 of 443 is 7% — and the figure is the best of the
        // three as a letter, over two plain words.
        { value: 'A+', label: 'school grade', topic: 'schools' },
        { value: '25 mi', label: 'north of Atlanta', topic: 'convenience' },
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
    expect(communityGlance({ city: 'Alpharetta', profile: estimated })?.cells[0]).toEqual({
      value: '$910K',
      label: 'est. home value',
      topic: 'potential',
    });
    // An estimate alone is enough: a new community's city may have no series.
    const { homeValue: _, ...newBuild } = estimated;
    expect(communityGlance({ city: 'Alpharetta', profile: newBuild })?.cells[0]?.value).toBe(
      '$910K',
    );
  });

  it('says the drive to the highway where it was measured, over the distance to Atlanta', () => {
    const measured = {
      ...windward,
      highway: {
        display: '3 min',
        label: 'to GA-400',
        basis: 'Drive to the nearest GA-400 on-ramp, 0.9 mi, without traffic',
      },
    };
    expect(communityGlance({ city: 'Alpharetta', ...at, profile: measured })?.cells[2]).toEqual({
      value: '3 min',
      label: 'to GA-400',
      topic: 'convenience',
    });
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

  it('leaves out what it has no figure for', () => {
    const glance = communityGlance({ city: 'Duluth', county: null, profile: null });
    expect(glance).toEqual({ place: { lead: 'Duluth' }, cells: [], named: [] });
  });

  it('prints one school as it stands, in the singular', () => {
    const one = { ...windward, ranks: { rows: [school('High', '#31', 'of 443 in GA', 93.2)] } };
    expect(communityGlance({ city: 'Alpharetta', profile: one })?.cells[1]).toEqual({
      value: 'A',
      label: 'school grade',
      topic: 'schools',
    });
  });

  it('gives no letter past the top half — the standing in words, as before', () => {
    const rows = [
      school('Elementary', '#800', 'of 1,220 in GA', 34.4),
      school('High', '#270', 'of 443 in GA', 39),
    ];
    const lower = { ...windward, ranks: { rows } };
    expect(communityGlance({ city: 'Alpharetta', profile: lower })?.cells[1]).toEqual({
      value: 'Top 61%',
      label: 'best school nearby',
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
        // The page's first home value row, and whose it is.
        { value: '$550K', label: 'median home · county', topic: 'cost' },
        { value: '97.5%', label: 'graduate in 4 years', topic: 'schools' },
        // Between off-peak (52) and rush (83): one number, not the range —
        // and no miles beside it.
        { value: '68 min', label: 'drive to downtown', topic: 'convenience' },
      ],
    });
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
      label: 'median home value',
      topic: 'cost',
    });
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
    expect(cityGlance({ ...place, profile: suwanee })?.cells[1]).toEqual({
      value: '97.4%',
      // Said as the top one: it is not every school's.
      label: 'top graduation rate',
      topic: 'schools',
    });
  });

  it("grades a city's schools by its typical one, over the graduation rate", () => {
    // Johns Creek's seventeen, as its page lists them.
    const shares = [1, 1, 1, 2, 3, 3, 3, 4, 4, 5, 5, 5, 5, 5, 6, 22, 41];
    const schools = shares.map((share) => ({ share }));
    expect(cityGlance({ ...place, profile: cityProfile(), schools })?.cells[1]).toEqual({
      value: 'A+',
      label: 'school grade',
      topic: 'schools',
    });
    // Buford's thirteen: the middle one is in the top 14%.
    const buford = [6, 7, 7, 10, 10, 12, 14, 16, 18, 25, 29, 32, 47].map((share) => ({ share }));
    expect(cityGlance({ ...place, profile: cityProfile(), schools: buford })?.cells[1]).toEqual({
      value: 'A−',
      label: 'school grade',
      topic: 'schools',
    });
    // No scored school, or a typical one past the scale: the graduation rate.
    for (const none of [[], [{ share: 70 }]]) {
      expect(cityGlance({ ...place, profile: cityProfile(), schools: none })?.cells[1]?.label).toBe(
        'graduate in 4 years',
      );
    }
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
  const named = (profile: CommunityProfile) =>
    communityGlance({ city: 'Alpharetta', state: 'GA', ...at, profile })?.named;
  const withHigh = (note: string) =>
    ({
      ...windward,
      priceRange: { lo: 689_900, mid: 900_000, hi: 1_900_000, basis: 'sold', count: 129 },
      ranks: {
        rows: windward.ranks?.rows.map((r) => (r.label === 'High' ? { ...r, note } : r)),
      },
    }) as unknown as CommunityProfile;

  it('prints the price as the range homes there sell in, and says it is the place’s', () => {
    expect(named(withHigh('Alpharetta HS'))?.[0]).toEqual({
      value: '$690K–$1.9M',
      label: 'home prices here',
      topic: 'potential',
    });
    // No range held: the single figure, as the other block prints it.
    expect(named(windward)?.[0]?.value).toBe('$747K');
  });

  it('names the high school under its own letter, not the best level’s', () => {
    // #31 of 443 is the top 7%: an A. The elementaries make the place an A+.
    expect(named(withHigh('Alpharetta HS'))?.[1]).toEqual({
      value: 'A',
      label: 'Alpharetta High',
      topic: 'schools',
    });
    expect(named(withHigh('Lambert'))?.[1]?.label).toBe('Lambert High');
    expect(named(withHigh('West Forsyth High School'))?.[1]?.label).toBe('West Forsyth High');
  });

  it('keeps the place’s letter when no one high school is named', () => {
    expect(named(withHigh('two serve it'))?.[1]).toEqual({
      value: 'A+',
      label: 'school grade',
      topic: 'schools',
    });
    expect(named(windward)?.[1]?.label).toBe('school grade');
  });
});
