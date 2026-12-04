import { type StatsRow, buildStats } from '@/lib/fmls-stats/build';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketView } from './MarketView';

function sale(over: Partial<StatsRow>): StatsRow {
  return {
    ListingKey: Math.random().toString(36),
    ClosePrice: 400_000,
    ListPrice: 400_000,
    CloseDate: '2026-11-10',
    ListAgentMlsId: 'A1',
    ListOfficeName: 'Example Realty',
    SubdivisionName: 'Windward',
    CountyOrParish: 'Fulton - GA',
    City: 'Alpharetta',
    PropertyCondition: ['Resale'],
    PropertySubType: 'Single Family Residence',
    DaysOnMarket: 30,
    Latitude: 34.09,
    Longitude: -84.25,
    CommunityFeatures: null,
    ...over,
  };
}

describe('MarketView', () => {
  it('opens on the last 12 months with every figure filled in', () => {
    const stats = buildStats({
      closed: [
        ...Array.from({ length: 7 }, () => sale({})),
        sale({ CloseDate: '2025-03-02', ClosePrice: 900_000 }),
      ],
      active: [sale({ ListPrice: 500_000 }), sale({ ListPrice: 650_000 })],
      lastMonth: '2026-11',
      builtAt: '2026-12-04T00:00:00Z',
      percho: [],
      filmed: new Set(),
    });
    const html = renderToStaticMarkup(<MarketView stats={stats} />);
    // Seven sales in the window, $2.8M, at list price, 30 days; the eighth is the year before.
    for (const figure of ['>7<', '$2.80M', '100.0%', '>30<', '▲ 600.0% vs the 12 months before'])
      expect(html).toContain(figure);
    // Two homes for sale against seven sales a year.
    expect(html).toContain('3.4 months of supply');
    expect(html).toContain('Fulton');
  });
});
