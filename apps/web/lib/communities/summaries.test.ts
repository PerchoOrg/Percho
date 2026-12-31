import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCommunitySummaries } from './summaries';

const { rows, basic, films, stills } = vi.hoisted(() => ({
  rows: vi.fn(),
  basic: vi.fn(),
  films: vi.fn(),
  stills: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createUncachedServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({
        in: async () => rows(),
        eq: () => ({ in: async (_: string, ids: string[]) => basic(table, ids) }),
      }),
    }),
  }),
}));
vi.mock('@/lib/feed/vertical-videos', () => ({
  fetchVerticalVideos: async () => ({ byCommunity: films() }),
}));
vi.mock('@/lib/basic-cards/stills', () => ({
  readStills: async () => stills(),
  readSold: async () => new Map(),
}));

const row = (id: string, more: object = {}) => ({
  id,
  slug: `slug-${id}`,
  name: `${id} `,
  city: 'Suwanee',
  state: 'GA',
  county: 'Gwinnett',
  status: 'active',
  cover_storage_path: `${id}.jpg`,
  lat: 34,
  lng: -84,
  profile: null,
  ...more,
});

describe('fetchCommunitySummaries', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test');
    films.mockReturnValue(new Map([['a', 'film']]));
    stills.mockReturnValue(
      new Map([
        ['a', [{ url: 'https://x.test/still-a.jpg' }]],
        ['b', [{ url: 'https://x.test/still-b.jpg' }]],
      ]),
    );
    basic.mockReset().mockResolvedValue({ data: [], error: null });
  });

  it("answers in the order asked for: a film's cover, or the basic card's", async () => {
    rows.mockReturnValue({ data: [row('a'), row('b')], error: null });
    const [b, a] = await fetchCommunitySummaries(['b', 'a']);
    expect(a).toMatchObject({
      id: 'a',
      slug: 'slug-a',
      name: 'a',
      heroUrl: 'https://db.test/storage/v1/object/public/community-covers/a.jpg',
      center: { lat: 34, lng: -84 },
    });
    expect(b?.heroUrl).toBe('https://x.test/still-b.jpg');
    expect(basic).not.toHaveBeenCalled();
  });

  it('leaves out a place that has no page, and only that', async () => {
    rows.mockReturnValue({
      data: [row('c', { status: 'draft' }), row('d', { status: 'draft' })],
      error: null,
    });
    basic.mockResolvedValue({ data: [{ place_id: 'c' }], error: null });
    const got = await fetchCommunitySummaries(['c', 'd', 'e']);
    expect(got.map((c) => c.id)).toEqual(['c']);
    expect(basic).toHaveBeenCalledWith('basic_card_places', ['c', 'd']);
  });

  it('throws when a read fails: a place left out would read as gone', async () => {
    rows.mockReturnValue({ data: null, error: { message: 'timeout' } });
    await expect(fetchCommunitySummaries(['a'])).rejects.toThrow('timeout');
  });
});
