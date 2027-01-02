import { describe, expect, it } from 'vitest';
import { type UsCosts, propertyTaxIn, readAreaCosts, studiedCosts } from './area-costs';

/** Census Reporter, 2026-12-30, cut to what is read. */
const reporter = {
  data: {
    '31000US12060': {
      B25077: { estimate: { B25077001: 402100 } },
      B25103: { estimate: { B25103001: 3254, B25103002: 3528 } },
    },
  },
  release: { id: 'acs2024_1yr', years: '2024' },
};

describe('propertyTaxIn', () => {
  it('is the middle bill over the middle value, in percent', () => {
    expect(propertyTaxIn(reporter, '12060')).toEqual({
      rate: 0.81,
      source: 'U.S. Census Bureau, 2024',
    });
  });

  it('is nothing where the Bureau has no figure', () => {
    expect(propertyTaxIn(reporter, '42660')).toBeNull();
    expect(propertyTaxIn(null, '12060')).toBeNull();
    expect(
      propertyTaxIn(
        {
          data: {
            '31000US12060': {
              B25077: { estimate: { B25077001: null } },
              B25103: { estimate: { B25103001: 3254 } },
            },
          },
        },
        '12060',
      ),
    ).toBeNull();
  });
});

describe('readAreaCosts', () => {
  it('reads what is kept, a state with no income tax included', () => {
    const costs = {
      incomeTax: { rate: 0, source: 'Washington Department of Revenue' },
      insurance: { usd: 1516, source: 'Consumer Federation of America, 2024' },
    };
    expect(readAreaCosts({ costs })).toEqual(costs);
  });

  it('is nothing for a row with none, or with one that is not a figure', () => {
    expect(readAreaCosts({})).toBeUndefined();
    expect(readAreaCosts({ costs: {} })).toBeUndefined();
    expect(readAreaCosts({ costs: { insurance: { usd: 'a lot', source: 'x' } } })).toBeUndefined();
    expect(readAreaCosts(null)).toBeUndefined();
  });
});

describe('studiedCosts', () => {
  const table: UsCosts = {
    incomeTax: {
      source: 'Tax Foundation, 2026',
      states: { GA: 4.99, OH: 2.75, TX: 0 },
      own: { GA: 'Georgia Department of Revenue, 2026' },
    },
    insurance: {
      source: 'Consumer Federation of America, 2024',
      states: { GA: 3037, OH: 2115 },
      metros: { '12060': 2961 },
    },
  };

  it("has the area's own premium where the study has one, and the state's said to be the state's", () => {
    expect(studiedCosts(table, { state: 'GA', cbsa_code: '12060' })).toEqual({
      incomeTax: { rate: 4.99, source: 'Georgia Department of Revenue, 2026' },
      insurance: { usd: 2961, source: 'Consumer Federation of America, 2024' },
    });
    expect(studiedCosts(table, { state: 'OH', cbsa_code: '10420' })).toEqual({
      incomeTax: { rate: 2.75, source: 'Tax Foundation, 2026' },
      insurance: { usd: 2115, source: 'Consumer Federation of America, 2024, statewide' },
    });
  });

  it('says a state with no income tax has none, and nothing of what the study leaves out', () => {
    expect(studiedCosts(table, { state: 'TX', cbsa_code: null })).toEqual({
      incomeTax: { rate: 0, source: 'Tax Foundation, 2026' },
    });
  });
});
