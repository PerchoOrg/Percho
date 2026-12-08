import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * An FMLS home whose photos are the feed's own (phase783): no `listing_photos`
 * rows, the gallery on the listing row. The card must still be a photo card —
 * a listing with neither film nor photo is dropped — and a list of everything
 * must not read 580 galleries to draw one photo of each.
 */
const A = 'https://cdn.example.com/k/1.jpeg';
const B = 'https://cdn.example.com/k/2.jpeg';
const HOME = {
  id: 'l-1',
  slug: '12-oak-lane-7000001',
  address: '12 Oak Lane',
  city: 'Suwanee',
  state: 'GA',
  zip: '30024',
  price: 650_000,
  beds: 4,
  baths: 3,
  sqft: 2900,
  year_built: 2004,
  description: [],
  community_id: null,
  agent_id: null,
  cover_url: A,
  external_agent_name: 'An Agent',
  external_agent_phone: null,
  external_office: 'A Brokerage',
  source: 'fmls_bridge',
  source_id: 'k',
  mls_number: '7000001',
  created_at: '2026-12-08T00:00:00Z',
  fmls_synced_at: '2026-12-08T00:00:00Z',
  fmls_status: 'Active',
  bgm_path: 'acoustic/a.mp3',
};
const GALLERY = [
  { url: A, w: 1024, h: 682 },
  { url: B, w: 1024, h: 768 },
];

const listingSelects: string[] = [];

function fakeQuery(table: string): unknown {
  let select = '';
  const chain: Record<string, unknown> = {
    // biome-ignore lint/suspicious/noThenProperty: supabase-js query builders are thenables; the fake has to be one too.
    then: (resolve: (v: unknown) => void) => {
      const whole = select.includes(', remote_photos,');
      const rows =
        table !== 'listings'
          ? []
          : [whole ? { ...HOME, remote_photos: GALLERY } : { ...HOME, remote_cover: GALLERY[0] }];
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    },
  };
  for (const m of ['in', 'or', 'eq', 'order', 'range']) chain[m] = () => chain;
  chain.select = (columns: string) => {
    select = columns;
    if (table === 'listings') listingSelects.push(columns);
    return chain;
  };
  return chain;
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => fakeQuery(table) }),
}));

const { fetchBrowseCards } = await import('./browse-cards');

beforeEach(() => {
  listingSelects.length = 0;
});

describe("fetchBrowseCards — a home whose photos are the feed's", () => {
  it("is a photo card of the whole gallery in one community's deck", async () => {
    const [card] = await fetchBrowseCards(0, 12, { communityId: 'c-1' });
    expect(card?.mediaKind).toBe('photo');
    expect(card?.heroPhotoUrl).toBe(A);
    expect(card?.gallery).toEqual([
      { url: A, w: 1024, h: 682 },
      { url: B, w: 1024, h: 768 },
    ]);
    expect(card?.photoCount).toBe(2);
    expect(card?.listing.bgmPath).toBe('acoustic/a.mp3');
  });

  it('reads only its first photo for a list of everything', async () => {
    const [card] = await fetchBrowseCards(0, 12);
    expect(listingSelects[0]).toContain('remote_cover:remote_photos->0');
    expect(listingSelects[0]).not.toContain(', remote_photos,');
    expect(card?.heroPhotoUrl).toBe(A);
    expect(card?.photos).toEqual([A]);
  });
});
