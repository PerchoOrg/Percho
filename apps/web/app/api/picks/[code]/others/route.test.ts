import { beforeEach, describe, expect, it, vi } from 'vitest';

const othersAt = vi.hoisted(() => vi.fn());
const mobileUser = vi.hoisted(() => vi.fn());
vi.mock('@/lib/picks/server', () => ({ othersAt }));
vi.mock('@/lib/agent-films/server', () => ({ mobileUser }));

import { GET } from './route';

const read = async (code: string, query = '') => {
  const res = await GET(new Request(`https://www.percho.co/api/picks/${code}/others${query}`), {
    params: Promise.resolve({ code }),
  });
  return { status: res.status, body: await res.json() };
};

describe('GET /api/picks/<code>/others', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mobileUser.mockResolvedValue(null);
  });

  it('says what the others on the link said, to the browser that asks', async () => {
    const others = [{ name: 'Mei', answers: [{ placeId: 'a', answer: 'like' }] }];
    othersAt.mockResolvedValue(others);
    expect(await read('abc234defg', '?browser=phone0001')).toEqual({
      status: 200,
      body: { others },
    });
    expect(othersAt).toHaveBeenCalledWith(
      'abc234defg',
      expect.objectContaining({ browser: 'phone0001' }),
    );
  });

  it('has nothing to say of a link that is closed or was never made', async () => {
    othersAt.mockResolvedValue(null);
    expect((await read('abc234defg')).status).toBe(404);
    expect((await read('no')).status).toBe(404);
    expect(othersAt).toHaveBeenCalledTimes(1);
  });
});
