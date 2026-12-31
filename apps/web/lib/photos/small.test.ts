import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A data cache of our own: what was kept, by the arguments it was kept under. */
const kept = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache:
    (fn: (...args: unknown[]) => Promise<unknown>) =>
    async (...args: unknown[]) => {
      // As Next has it: the function's text is part of the key.
      const key = `${fn}-${JSON.stringify(args)}`;
      if (!kept.has(key)) kept.set(key, await fn(...args));
      return kept.get(key);
    },
}));

import { NoSmallPhoto, smallPhoto } from './small';

let etag: string;
let original: Buffer;
let asked: string[];
/** Storage's answers to come that are not good ones, by status; 0 is none at all. */
let bad: number[];

beforeEach(async () => {
  kept.clear();
  asked = [];
  bad = [];
  etag = '"one"';
  original = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: '#357' },
  })
    .jpeg()
    .toBuffer();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubGlobal('fetch', async (url: string, init: { method: string }) => {
    asked.push(`${init.method} ${url}`);
    const status = bad.shift();
    if (status === 0) throw new Error('no answer');
    if (status) return new Response(null, { status });
    if (url.endsWith('/gone.jpg')) return new Response(null, { status: 400 });
    return new Response(init.method === 'HEAD' ? null : new Uint8Array(original), {
      headers: { etag },
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const gets = () => asked.filter((a) => a.startsWith('GET')).length;

describe('smallPhoto', () => {
  it('cuts a cover from its own bucket, to its size', async () => {
    const m = await sharp(await smallPhoto('cover', 'a/b 1.jpg')).metadata();
    expect([m.width, m.height, m.format]).toEqual([600, 800, 'jpeg']);
    expect(asked[0]).toBe(
      'HEAD https://x.supabase.co/storage/v1/object/public/community-covers/a/b%201.jpg',
    );
  });

  it('cuts it once, and again when the file at its path is another', async () => {
    await smallPhoto('coverWide', 'a.jpg');
    await smallPhoto('coverWide', 'a.jpg');
    expect(gets()).toBe(1);
    etag = '"two"';
    await smallPhoto('coverWide', 'a.jpg');
    expect(gets()).toBe(2);
  });

  it('keeps it under a name of our own, whatever this file compiles to', async () => {
    await smallPhoto('cover', 'a.jpg');
    expect([...kept.keys()][0]).toMatch(/^cutPhoto-\["cover","a.jpg"/);
  });

  it('keeps a large one too, cut once', async () => {
    const m = await sharp(await smallPhoto('full', 'a.jpg')).metadata();
    expect([m.width, m.height]).toEqual([1200, 800]);
    await smallPhoto('full', 'a.jpg');
    expect(gets()).toBe(1);
    expect(kept.size).toBe(1);
  });

  it('says there is no such photo, and that one is not an image, and keeps neither', async () => {
    await expect(smallPhoto('cover', 'gone.jpg')).rejects.toMatchObject({
      status: 404,
    });
    original = Buffer.from('not a picture');
    const err = await smallPhoto('cover', 'text.jpg').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NoSmallPhoto);
    expect(err).toMatchObject({ status: 415 });
    expect(kept.size).toBe(0);
  });

  it('asks a second time when Storage does not answer well', async () => {
    bad = [400];
    expect((await smallPhoto('cover', 'a.jpg')).length).toBeGreaterThan(0);
    bad = [0, 503];
    await expect(smallPhoto('cover', 'a.jpg')).rejects.toMatchObject({ status: 502 });
  });
});
