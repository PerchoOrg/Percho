import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listingMusic } from './listing-music';

describe('listingMusic', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co/'));
  afterEach(() => vi.unstubAllEnvs());

  it("takes each listing's newest track as a public bgm URL", () => {
    const m = listingMusic([
      { listing_id: 'a', bgm: { path: 'acoustic/01-carefree.mp3' } },
      { listing_id: 'a', bgm: { path: 'piano/older.mp3' } },
      { listing_id: 'b', bgm: { path: 'piano/ai-modern 2.mp3' } },
    ]);
    expect(m.get('a')).toBe(
      'https://x.supabase.co/storage/v1/object/public/bgm/acoustic/01-carefree.mp3',
    );
    expect(m.get('b')).toBe(
      'https://x.supabase.co/storage/v1/object/public/bgm/piano/ai-modern%202.mp3',
    );
  });

  it('skips rows without a usable path', () => {
    const m = listingMusic([
      { listing_id: 'a', bgm: null },
      { listing_id: 'a', bgm: { path: 'no-folder.mp3' } },
      { listing_id: 'a', bgm: { path: 42 } },
      { listing_id: 'a', bgm: { path: 'piano/kept.mp3' } },
    ]);
    expect(m.get('a')).toBe('https://x.supabase.co/storage/v1/object/public/bgm/piano/kept.mp3');
  });
});
