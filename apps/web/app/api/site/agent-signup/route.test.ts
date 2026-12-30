import { beforeEach, describe, expect, it, vi } from 'vitest';

type Failure = { code: string } | null;
const insert = vi.fn(
  async (_row: Record<string, unknown>): Promise<{ error: Failure }> => ({
    error: null,
  }),
);
const update = vi.fn((_change: Record<string, unknown>) => ({
  eq: () => ({ eq: async () => ({ error: null }) }),
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ from: () => ({ insert, update }) }),
}));

const { POST } = await import('./route');

let sender = 0;
const post = (body: unknown, from = `10.0.0.${sender++}`) =>
  POST(
    new Request('http://test/api/site/agent-signup', {
      method: 'POST',
      headers: { 'x-forwarded-for': from },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

describe('POST /api/site/agent-signup', () => {
  beforeEach(() => {
    insert.mockClear();
    update.mockClear();
  });

  it('keeps the address, what was asked for, the place and the link it came by', async () => {
    const res = await post({
      email: 'Ann@kw.com',
      wants: 'updates',
      place: 'Cary, NC',
      source: 'kw-office',
    });
    expect(res.status).toBe(200);
    expect(insert).toHaveBeenCalledWith({
      email: 'ann@kw.com',
      wants: 'updates',
      place: 'Cary, NC',
      source: 'kw-office',
    });
  });

  it('answers an address it has as it answers a new one, keeping a place named since', async () => {
    insert.mockResolvedValue({ error: { code: '23505' } });
    expect((await post({ email: 'a@b.co', wants: 'updates' })).status).toBe(200);
    expect(update).not.toHaveBeenCalled();
    expect((await post({ email: 'a@b.co', wants: 'updates', place: 'Cary' })).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ place: 'Cary' });
    insert.mockResolvedValue({ error: { code: '57014' } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await post({ email: 'a@b.co', wants: 'updates' })).status).toBe(500);
    insert.mockResolvedValue({ error: null });
  });

  it('keeps nothing from a bot or a malformed body, and stops a flood', async () => {
    expect((await post({ email: 'a@b.co', wants: 'updates', website: 'x' })).status).toBe(200);
    expect((await post('{nope')).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
    const codes = [];
    for (let i = 0; i < 6; i++) {
      codes.push((await post({ email: `a${i}@b.co`, wants: 'updates' }, '1.1.1.1')).status);
    }
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
