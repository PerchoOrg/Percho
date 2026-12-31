import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { storeMark } from './cover-mark';

const stored: { bucket: string; path: string; file: Buffer }[] = [];
const sb = {
  storage: {
    from: (bucket: string) => ({
      upload: async (path: string, file: Buffer) => {
        stored.push({ bucket, path, file });
        return { error: null };
      },
    }),
  },
} as unknown as SupabaseClient;

const bytes = (b: Buffer) => new Uint8Array(b).buffer;

describe('storeMark', () => {
  it('keeps a small square beside the cover', async () => {
    const photo = await sharp({
      create: { width: 900, height: 600, channels: 3, background: '#283' },
    })
      .jpeg()
      .toBuffer();
    expect(await storeMark(sb, 'c-1/a.jpg', bytes(photo))).toBeNull();
    const [one] = stored;
    expect([one?.bucket, one?.path]).toEqual(['community-covers', 'marks/c-1/a.jpg']);
    const m = await sharp(one?.file).metadata();
    expect([m.width, m.height, m.format]).toEqual([120, 120, 'jpeg']);
  });

  it('says what went wrong and does not throw: a cover stands without its mark', async () => {
    expect(await storeMark(sb, 'c-1/b.jpg', bytes(Buffer.from('no picture')))).toMatch(/./);
    expect(stored).toHaveLength(1);
  });
});
