import { describe, expect, it, vi } from 'vitest';

const cards = vi.fn();
const rows = vi.fn();
vi.mock('@/lib/communities/list', () => ({ fetchCommunityListCards: cards }));
vi.mock('@/lib/supabase/server', () => ({ createAnonClient: () => ({}) }));
vi.mock('@/lib/supabase/paginate', () => ({ readByIds: rows }));
const { NEAR_PLACE_MAX, communitiesNearPlaces, nearestCommunities } = await import('./near-places');

const PARK = { id: 'park', lat: 34.0672, lng: -84.2184 };
/** `miles` north of the park. */
const at = (slug: string, miles: number) => ({
  id: `id-${slug}`,
  slug,
  name: slug,
  lat: PARK.lat + (miles * 1609.344) / 111_320,
  lng: PARK.lng,
  coverPath: `${slug}/c.jpg`,
});

describe('nearestCommunities', () => {
  it('nearest first, six at most, none past three miles', () => {
    const all = [2.9, 0.3, 3.2, 1.1, 0.8, 1.7, 1.8, 2.1].map((m) => at(`c${m}`, m));
    const near = nearestCommunities(PARK, all);
    expect(near).toHaveLength(NEAR_PLACE_MAX);
    expect(near[0]).toEqual({ slug: 'c0.3', distance: '0.3 mi' });
    expect(near.map((c) => c.slug)).toEqual(['c0.3', 'c0.8', 'c1.1', 'c1.7', 'c1.8', 'c2.1']);
  });

  it('does not say "0.0 mi" of a community the place stands in', () => {
    expect(nearestCommunities(PARK, [at('here', 0)])[0]?.distance).toBe('0.1 mi');
  });
});

describe('communitiesNearPlaces', () => {
  it('leaves out the page’s own community, and one with no point or no cover', async () => {
    cards.mockResolvedValue([
      at('windward', 0.1),
      at('cambridge', 0.8),
      { ...at('nowhere', 0.2), lat: null },
      { ...at('no-cover', 0.2), coverPath: null },
      at('far', 9),
    ]);
    rows.mockResolvedValue([
      {
        id: 'id-cambridge',
        priceRange: { lo: 600_000, mid: 802_000, hi: 950_000, basis: 'sold', count: 40 },
        cityPrice: null,
        estimate: null,
        homeValue: null,
      },
    ]);
    const { near, communities } = await communitiesNearPlaces([PARK], 'id-windward');
    expect(near.get('park')).toEqual([{ slug: 'cambridge', distance: '0.8 mi' }]);
    expect(communities).toEqual([expect.objectContaining({ slug: 'cambridge', price: '$802K' })]);
    expect(communities[0]?.photoUrl).toContain('/api/photo/coverWide/cambridge/c.jpg');
  });
});
