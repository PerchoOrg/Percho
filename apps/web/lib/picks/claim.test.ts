import { beforeEach, describe, expect, it, vi } from 'vitest';

const people = vi.hoisted(() => ({ openByCode: vi.fn(), claim: vi.fn() }));
const agentOf = vi.hoisted(() => vi.fn());
vi.mock('./people', async (real) => ({ ...(await real<object>()), ...people }));
vi.mock('@/lib/agent-films/server', async (real) => ({ ...(await real<object>()), agentOf }));

import { claimPick } from './server';

const LINK = { id: 'link', agent_id: 'grace', thread_id: null };
const user = { id: 'u1', name: 'Grace Walk' };

describe('a link opened in the app, signed in', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    people.openByCode.mockResolvedValue(LINK);
    people.claim.mockResolvedValue(LINK);
  });

  it('is the list of whoever opens it', async () => {
    agentOf.mockResolvedValue(null);
    expect(await claimPick('abc234defg', { user })).toEqual({
      kept: true,
      threadId: null,
    });
    expect(people.claim).toHaveBeenCalledWith(LINK, { user });
    // Another agent may be looking for a home of their own.
    agentOf.mockResolvedValue({ id: 'vivian' });
    await claimPick('abc234defg', { user });
    expect(people.claim).toHaveBeenCalledTimes(2);
  });

  it('says which conversation it is in', async () => {
    agentOf.mockResolvedValue(null);
    people.claim.mockResolvedValue({ ...LINK, thread_id: 't1' });
    expect(await claimPick('abc234defg', { user })).toEqual({
      kept: true,
      threadId: 't1',
    });
  });

  it('makes nobody of the agent who sent it', async () => {
    agentOf.mockResolvedValue({ id: 'grace' });
    expect(await claimPick('abc234defg', { user })).toEqual({
      kept: false,
      threadId: null,
    });
    expect(people.claim).not.toHaveBeenCalled();
  });

  it('is nothing once it is closed', async () => {
    people.openByCode.mockResolvedValue(null);
    agentOf.mockResolvedValue(null);
    expect(await claimPick('abc234defg', { user })).toBeNull();
  });

  it('is not kept while they have not said who they are', async () => {
    agentOf.mockResolvedValue(null);
    people.claim.mockResolvedValue(null);
    expect(await claimPick('abc234defg', { user })).toEqual({
      kept: false,
      threadId: null,
    });
  });
});
