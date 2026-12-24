import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ pickPage: vi.fn(), ownPick: vi.fn() }));
const mobileUser = vi.hoisted(() => vi.fn());
const placeSubtitles = vi.hoisted(() => vi.fn());
const placeFacts = vi.hoisted(() => vi.fn());
vi.mock('@/lib/picks/server', () => server);
vi.mock('@/lib/picks/subtitles', () => ({ placeSubtitles }));
vi.mock('@/lib/picks/facts', () => ({ placeFacts }));
vi.mock('@/lib/agent-films/server', () => ({ mobileUser }));

import { GET } from './route';

const read = async () => {
  const res = await GET(new Request('https://www.percho.co/api/picks/abc234defg'), {
    params: Promise.resolve({ code: 'abc234defg' }),
  });
  return { status: res.status, body: await res.json() };
};

const PAGE = { closed: false, code: 'abc234defg', lang: 'zh', places: [{ id: 'a' }, { id: 'b' }] };

const FACTS = { good: [{ line: '私家湖', why: '可以划船。', source: 'material' }], watch: [] };

describe('GET /api/picks/<code>', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    server.pickPage.mockResolvedValue(PAGE);
    placeSubtitles.mockResolvedValue(new Map([['a', [[[0, 0.1, '湖边']]]]]));
    placeFacts.mockResolvedValue(new Map([['a', FACTS]]));
  });

  it('says nothing of whose list it is to somebody signed out', async () => {
    mobileUser.mockResolvedValue(null);
    const { status, body } = await read();
    expect(status).toBe(200);
    expect(body.page.code).toBe('abc234defg');
    expect(body).not.toHaveProperty('mine');
    expect(server.ownPick).not.toHaveBeenCalled();
  });

  it('sends the films’ subtitles and the places’ facts in the language the list is in', async () => {
    mobileUser.mockResolvedValue(null);
    expect((await read()).body.page.places).toEqual([
      { id: 'a', subtitles: [[[0, 0.1, '湖边']]], placeFacts: FACTS },
      { id: 'b', subtitles: [], placeFacts: null },
    ]);
    expect(placeSubtitles).toHaveBeenCalledWith(PAGE.places, 'zh');
    expect(placeFacts).toHaveBeenCalledWith(PAGE.places, 'zh');
  });

  it('reads no subtitles for a list that was closed', async () => {
    mobileUser.mockResolvedValue(null);
    server.pickPage.mockResolvedValue({ closed: true, agentName: 'Vivian', lang: 'zh' });
    expect((await read()).body.page).toMatchObject({ closed: true, lang: 'zh' });
    expect(placeSubtitles).not.toHaveBeenCalled();
  });

  it('nor to a signed-in buyer', async () => {
    mobileUser.mockResolvedValue({ id: 'buyer', email: null });
    server.ownPick.mockResolvedValue(null);
    const { status, body } = await read();
    expect(status).toBe(200);
    expect(body).not.toHaveProperty('mine');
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
