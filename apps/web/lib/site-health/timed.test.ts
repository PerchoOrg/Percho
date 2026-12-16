import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(async () => ({ error: null }));
const waited: Promise<unknown>[] = [];
vi.mock('@/lib/supabase/server', () => ({
  createUncachedServiceClient: () => ({ from: () => ({ insert }) }),
}));
vi.mock('@vercel/functions', () => ({ waitUntil: (p: Promise<unknown>) => waited.push(p) }));

import { PROBE_HEADER, timed } from './timed';

describe('timed', () => {
  beforeEach(() => {
    insert.mockClear();
    waited.length = 0;
  });
  afterEach(() => vi.unstubAllEnvs());

  const handler = timed('/api/mobile/feed', 'GET', async (_request: Request) =>
    Response.json({}, { status: 201 }),
  );

  it('files the route, method, status and time of a production request', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const response = await handler(new Request('https://www.percho.co/api/mobile/feed?x=1'));
    await Promise.all(waited);
    expect(response.status).toBe(201);
    expect(response.headers.get('x-percho-route')).toBe('/api/mobile/feed');
    expect(insert).toHaveBeenCalledWith({
      route: '/api/mobile/feed',
      method: 'GET',
      status: 201,
      ms: expect.any(Number),
    });
  });

  it('files a handler that threw as a 500 and lets the error through', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const broken = timed('/api/mobile/x', 'POST', async () => {
      throw new Error('boom');
    });
    await expect(broken()).rejects.toThrow('boom');
    await Promise.all(waited);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: 500 }));
  });

  it("files nothing off production, nor for the health check's own request", async () => {
    await handler(new Request('https://www.percho.co/api/mobile/feed'));
    vi.stubEnv('VERCEL_ENV', 'production');
    await handler(
      new Request('https://www.percho.co/api/mobile/feed', { headers: { [PROBE_HEADER]: '1' } }),
    );
    expect(insert).not.toHaveBeenCalled();
  });
});
