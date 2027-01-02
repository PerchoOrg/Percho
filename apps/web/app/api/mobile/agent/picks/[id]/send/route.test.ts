import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendHomes = vi.fn();
const passOver = vi.fn();
const clientLists = vi.fn();
vi.mock('@/lib/agent-films/server', () => ({
  requireAgent: async () => ({ agent: { id: 'agent' } }),
}));
vi.mock('@/lib/picks/server', () => ({ sendHomes, passOver }));
vi.mock('@/lib/messages/server', () => ({ clientLists }));
vi.mock('@/lib/site-health/timed', () => ({
  timed: (_route: string, _method: string, run: unknown) => run,
}));

const { POST } = await import('./route');

const LIST = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const HOME = '33333333-3333-4333-8333-333333333333';
const LEFT = '44444444-4444-4444-8444-444444444444';

const post = (body: unknown) =>
  POST(new Request('https://x/send', { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: LIST }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  sendHomes.mockResolvedValue({ id: LIST });
  passOver.mockResolvedValue(undefined);
  clientLists.mockResolvedValue([LIST, OTHER]);
});

describe('POST /api/mobile/agent/picks/[id]/send', () => {
  it("passes what was looked at over in the client's other lists", async () => {
    const res = await post({ sent: [HOME], skipped: [LEFT] });
    expect(res.status).toBe(200);
    expect(sendHomes).toHaveBeenCalledWith('agent', LIST, [HOME], [LEFT], undefined);
    expect(passOver).toHaveBeenCalledWith('agent', [OTHER], [HOME, LEFT]);
  });

  it('is sent all the same when the other lists cannot be written', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    passOver.mockRejectedValue(new Error('down'));
    expect((await post({ sent: [HOME], skipped: [] })).status).toBe(200);
    expect(said).toHaveBeenCalledOnce();
    said.mockRestore();
  });

  it("has no other lists for one that is no client's", async () => {
    clientLists.mockResolvedValue(null);
    expect((await post({ sent: [], skipped: [HOME] })).status).toBe(200);
    expect(passOver).toHaveBeenCalledWith('agent', [], [HOME]);
  });
});
