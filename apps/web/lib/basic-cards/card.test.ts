import { describe, expect, it } from 'vitest';
import {
  type SoldRow,
  type Still,
  areaSizeLine,
  communityLines,
  timedStills,
  withSold,
} from './card';

const still = (id: string, credit?: Still['credit']): Still => ({
  id,
  url: `https://x/${id}.jpg`,
  thumbUrl: `https://x/${id}-s.jpg`,
  label: id,
  ...(credit ? { credit } : {}),
});

describe('a basic card as a film is sent', () => {
  it('gives each photograph an equal stretch, its label, one line and who took it', () => {
    const t = timedStills(
      [still('Pool', { of: 'Listing photo', name: 'Acme Realty' }), still('Entrance')],
      ['Sold for $350K to $513K', 'Built 2006 to 2025', 'More lines than photographs'],
    );
    expect(t.stills).toHaveLength(2);
    expect(t.tourSegments).toEqual([
      { name: 'Pool', endFraction: 0.5 },
      { name: 'Entrance', endFraction: 1 },
    ]);
    expect(t.subtitles.map((s) => s.text)).toEqual([
      'Sold for $350K to $513K',
      'Built 2006 to 2025',
    ]);
    expect(t.frameCredits).toEqual([{ from: 0, to: 0.5, text: 'Listing photo: Acme Realty' }]);
  });

  it('a photograph with nothing left to say has no line', () => {
    expect(timedStills([still('a'), still('b')], ['One']).subtitles).toEqual([
      { from: 0, to: 0.5, text: 'One' },
    ]);
  });
});

describe('what the homes sold say', () => {
  const sold = {
    sales: 25,
    kind_share: { house: 1, townhome: 0, condo: 0 },
    amenity_share: {},
    feature_share: {},
    computed_at: '2026-12-30T00:00:00Z',
    window_from: '2024-12-01',
    price: { lo: 350000, mid: 491710, hi: 513410, basis: 'sold', count: 25 },
  } as unknown as SoldRow;

  it('a community nobody has researched has its sales alone', () => {
    const profile = withSold(null, sold);
    expect(profile?.priceRange?.mid).toBe(491710);
    expect(communityLines(profile ?? {})[0]).toBe('Sold for $350K to $513K');
  });

  it('nothing known is nothing said', () => {
    expect(withSold(null, null)).toBeNull();
    expect(communityLines({})).toEqual([]);
  });
});

it("a metro area's size, with its rank", () => {
  expect(areaSizeLine('6.4M', 8)).toBe('6.4M people, the 8th largest metro area in the U.S.');
});
