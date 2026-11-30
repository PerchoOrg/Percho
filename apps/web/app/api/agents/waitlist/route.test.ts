import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ from: () => ({ insert }) }),
}));

import { POST } from './route';

const agent = {
  name: 'Dana Cole',
  email: 'dana@example.com',
  phone: '4045550123',
  brokerage: 'Keller Williams',
  mls_association: 'FMLS',
};

function post(body: unknown, ip: string) {
  return POST(
    new Request('https://www.percho.co/api/agents/waitlist', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/agents/waitlist', () => {
  beforeEach(() => insert.mockClear());

  it('keeps the meeting a QR code was printed for', async () => {
    const res = await post({ ...agent, source: 'kw-na-1201' }, '10.0.0.1');
    expect(res.status).toBe(200);
    expect(insert.mock.calls[0]?.[0]).toMatchObject({ source: 'kw-na-1201' });
  });

  it('files a sign-up with no source, or one that is not a slug, under the page', async () => {
    await post(agent, '10.0.0.2');
    await post({ ...agent, source: 'Robert"); drop table' }, '10.0.0.2');
    expect(insert.mock.calls.map((c) => c[0]?.source)).toEqual(['agents-page', 'agents-page']);
  });
});
