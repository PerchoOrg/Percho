import { describe, expect, it } from 'vitest';
import { type LineRow, priceTrend } from './home-prices';

const ATLANTA = {
  base_name: 'Greater Atlanta',
  base_first_month: '2000-03-01',
  base_prices: [150_000, 151_400],
};
const ZIP: LineRow = {
  place: 'zip:30005',
  name: 'ZIP 30005',
  source: 'zillow',
  first_month: '2000-03-01',
  prices: [240_499, 240_500],
  sales: null,
  ...ATLANTA,
};
const CITY: LineRow = { ...ZIP, place: 'city:ga:alpharetta', name: 'Alpharetta' };
const OWN: LineRow = {
  place: 'community:1',
  name: 'Windward',
  source: 'fmls',
  first_month: '2012-12-01',
  prices: [365_000, 899_000],
  sales: [70, 60],
  base_name: null,
  base_first_month: null,
  base_prices: null,
};
const PLACES = ['community:1', 'zip:30005', 'city:ga:alpharetta'];

describe('priceTrend', () => {
  it("sends the community's own sales, its ZIP's line and the metro area's, in thousands", () => {
    expect(priceTrend([CITY, OWN, ZIP], PLACES)).toEqual({
      own: { name: 'Windward', from: '2012-12', k: [365, 899], sold: [70, 60] },
      area: { name: 'ZIP 30005', from: '2000-03', k: [240, 241] },
      base: { name: 'Greater Atlanta', from: '2000-03', k: [150, 151] },
    });
  });
  it("takes the city's line where the ZIP has none", () => {
    expect(priceTrend([CITY], PLACES)?.area?.name).toBe('Alpharetta');
    expect(priceTrend([CITY], PLACES)?.own).toBeUndefined();
  });
  it('is nothing with no line, and has no second line for the country', () => {
    expect(priceTrend([], PLACES)).toBeUndefined();
    const us = priceTrend(
      [{ ...ZIP, place: 'us', base_name: null, base_first_month: null, base_prices: null }],
      ['us'],
    );
    expect(us).not.toHaveProperty('base');
  });
});
