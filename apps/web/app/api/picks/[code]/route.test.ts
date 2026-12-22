import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ pickPage: vi.fn(), ownPick: vi.fn() }));
const mobileUser = vi.hoisted(() => vi.fn());
vi.mock('@/lib/picks/server', () => server);
vi.mock('@/lib/agent-films/server', () => ({ mobileUser }));

import { GET } from './route';

const read = async () => {
  const res = await GET(new Request('https://www.percho.co/api/picks/abc234defg'), {
    params: Promise.resolve({ code: 'abc234defg' }),
  });
  return { status: res.status, body: await res.json() };
};

describe('GET /api/picks/<code>', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    server.pickPage.mockResolvedValue({ closed: false, code: 'abc234defg' });
  });

  it('says nothing of whose list it is to somebody signed out', async () => {
    mobileUser.mockResolvedValue(null);
    expect((await read()).body).toEqual({ page: { closed: false, code: 'abc234defg' } });
    expect(server.ownPick).not.toHaveBeenCalled();
  });

  it('nor to a signed-in buyer', async () => {
    mobileUser.mockResolvedValue({ id: 'buyer', email: null });
    server.ownPick.mockResolvedValue(null);
    expect((await read()).body).not.toHaveProperty('mine');
  });

  it('tells the agent who made it, so the app opens it as a preview', async () => {
    mobileUser.mockResolvedValue({ id: 'agent', email: null });
    server.ownPick.mockResolvedValue({ id: 'list', draft: true });
    expect((await read()).body.mine).toEqual({ id: 'list', draft: true });
    expect(server.ownPick).toHaveBeenCalledWith('abc234defg', 'agent');
  });

  it('answers 404 for a list that is not there', async () => {
    mobileUser.mockResolvedValue(null);
    server.pickPage.mockResolvedValue(null);
    expect((await read()).status).toBe(404);
  });
});
