import { describe, expect, it, vi } from 'vitest';

vi.mock('./entity-scope', () => ({ POI_PHOTO_BUCKET: 'photos' }));

const { storePoiPhoto } = await import('./store-photo');

describe('storePoiPhoto', () => {
  it('stores a photo without queueing it for enhancement: tag queues what its filter keeps', async () => {
    const insert = vi.fn(() => ({
      select: () => ({ single: async () => ({ data: { id: 'p1' }, error: null }) }),
    }));
    const sb = {
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
      from: () => ({ insert }),
    } as never;
    const stored = await storePoiPhoto(sb, 'poi1', {
      bytes: Buffer.from('x'),
      contentType: 'image/jpeg',
      width: 1024,
      height: 683,
      source: 'community_site',
      attribution: {},
    });
    expect(stored.ok).toBe(true);
    const row = (insert.mock.calls as unknown[][])[0]?.[0];
    expect(row).toMatchObject({ poi_id: 'poi1', status: 'pending' });
    // The column's own default on `poi_photos` is 'none'.
    expect(row).not.toHaveProperty('enhanced_status');
  });
});
