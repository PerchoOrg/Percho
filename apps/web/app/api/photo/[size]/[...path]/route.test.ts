import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/photos/small', () => ({
  NoSmallPhoto: class extends Error {},
  smallPhoto: async () => Buffer.from('jpeg'),
}));
vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));

import { GET } from './route';

const ask = (size: string, path = 'a/b.jpg') =>
  GET(new Request(`https://www.percho.co/api/photo/${size}/${path}`), {
    params: Promise.resolve({ size, path: path.split('/') }),
  });

describe('GET /api/photo/<size>/<path>', () => {
  it('answers with the photo, timed under its size', async () => {
    const res = await ask('full');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('x-percho-route')).toBe('/api/photo/full');
    expect((await ask('cover')).headers.get('x-percho-route')).toBe('/api/photo/cover');
  });

  it('refuses a size or a path that is not ours, untimed', async () => {
    const res = await ask('huge');
    expect(res.status).toBe(400);
    expect(res.headers.get('x-percho-route')).toBeNull();
    expect((await ask('full', '../x.jpg')).status).toBe(400);
  });
});
