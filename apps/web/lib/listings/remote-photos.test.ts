import { photoSizedUrl } from '@/lib/photos/sizes';
import { photoPublicUrl, preferredPhotoPath } from '@/lib/supabase/storage';
import { describe, expect, it } from 'vitest';
import { remotePhotoRows, remotePhotosOf } from './remote-photos';

const A = 'https://cdn.example.com/a/1.jpeg';
const B = 'https://cdn.example.com/a/2.jpeg';

describe('remotePhotosOf', () => {
  it('keeps the order and the sizes that are real', () => {
    expect(
      remotePhotosOf([
        { url: A, w: 1024, h: 682 },
        { url: B, w: 0, h: null },
      ]),
    ).toEqual([
      { url: A, w: 1024, h: 682 },
      { url: B, w: null, h: null },
    ]);
  });

  it('drops what is not an https photo, and reads no gallery as none', () => {
    expect(remotePhotosOf([{ url: 'http://x/1.jpg' }, { w: 1 }, null, 'x', { url: A }])).toEqual([
      { url: A, w: null, h: null },
    ]);
    expect(remotePhotosOf(null)).toEqual([]);
    expect(remotePhotosOf({ url: A })).toEqual([]);
  });
});

describe('remotePhotoRows', () => {
  it('is drawn by the readers of listing_photos rows from the feed, unmodified', () => {
    const rows = remotePhotoRows('L1', [{ url: A, w: 1024, h: 682 }, { url: B }]);
    expect(rows.map((r) => [r.listing_id, r.sort_order, r.width, r.height])).toEqual([
      ['L1', 0, 1024, 682],
      ['L1', 1, null, null],
    ]);
    const first = rows[0];
    if (!first) throw new Error('no row');
    expect(photoPublicUrl(preferredPhotoPath(first))).toBe(A);
    expect(photoSizedUrl(preferredPhotoPath(first), 'around')).toBe(A);
  });
});
