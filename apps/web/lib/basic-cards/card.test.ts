import { describe, expect, it } from 'vitest';
import { type SoldRow, type Still, coverCard, withSold } from './card';

const still = (id: string, credit?: Still['credit']): Still => ({
  id,
  url: `https://x/${id}.jpg`,
  thumbUrl: `https://x/${id}-s.jpg`,
  label: id,
  ...(credit ? { credit } : {}),
});

describe('a basic card as a film is sent', () => {
  it('is its cover from end to end, with its label and who took it, and no line', () => {
    expect(coverCard(still('Pool', { of: 'Listing photo', name: 'Acme Realty' }))).toEqual({
      stills: ['https://x/Pool.jpg'],
      tourSegments: [{ name: 'Pool', endFraction: 1 }],
      frameCredits: [{ from: 0, to: 1, text: 'Listing photo: Acme Realty' }],
    });
  });

  it('credits nobody where nobody is known', () => {
    expect(coverCard(still('a')).frameCredits).toEqual([]);
  });
});

describe('what the homes sold say', () => {
  const sold = {
    fmls_names: ['windward'],
    sales: 25,
    kind_share: { house: 1, townhome: 0, condo: 0 },
    amenity_share: {},
    feature_share: {},
    computed_at: '2026-12-30T00:00:00Z',
    window_from: '2024-12-01',
    price: { lo: 350000, mid: 491710, hi: 513410, basis: 'sold', count: 25 },
  } as unknown as SoldRow;

  it('a community nobody has researched has its sales alone', () => {
    const profile = withSold(null, sold, 'Windward');
    expect(profile?.priceRange?.mid).toBe(491710);
  });

  it('figures of a larger place say whose they are', () => {
    const part = withSold(null, sold, 'Windward - New Port Bay');
    expect(part?.salesOf).toBe('Windward');
    expect(withSold(null, sold, 'Windward')).not.toHaveProperty('salesOf');
  });

  it('nothing known is nothing said', () => {
    expect(withSold(null, null, 'Windward')).toBeNull();
  });
});
