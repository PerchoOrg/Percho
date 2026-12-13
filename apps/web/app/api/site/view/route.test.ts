import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));
vi.mock('@/lib/supabase/server', () => ({
  createUncachedServiceClient: () => ({ from: () => ({ insert }) }),
}));

const { POST } = await import('./route');

const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

const post = (body: unknown, ua = SAFARI) =>
  POST(
    new Request('http://test/api/site/view', {
      method: 'POST',
      headers: { 'user-agent': ua },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

describe('POST /api/site/view', () => {
  beforeEach(() => insert.mockClear());

  it('writes a page view, with what does not fit dropped rather than refused', async () => {
    const res = await post({
      path: '/c/vickery',
      visit: 'abc123def456',
      referrer: 'www.google.com',
      source: 'KW-Stanley',
    });
    expect(res.status).toBe(204);
    expect(insert).toHaveBeenCalledWith({
      path: '/c/vickery',
      visit: 'abc123def456',
      referrer: 'www.google.com',
      source: 'kw-stanley',
      phone: true,
    });
    await post({ path: '/', visit: 'NOT OK', source: '!!' });
    expect(insert).toHaveBeenLastCalledWith({
      path: '/',
      visit: null,
      referrer: null,
      source: null,
      phone: true,
    });
  });

  it('counts no crawler, no console page and no malformed body', async () => {
    await post({ path: '/' }, 'Mozilla/5.0 (compatible; Googlebot/2.1)');
    await post({ path: '/' }, '');
    await post({ path: '/admin/dashboard' });
    await post({ path: '/review/1' });
    await post({ path: 'no-slash' });
    await post({ path: '/?q=1' });
    await post('{nope');
    await post('x'.repeat(2000));
    expect(insert).not.toHaveBeenCalled();
  });
});
