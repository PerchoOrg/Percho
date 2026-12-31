import { describe, expect, it } from 'vitest';
import { lastAgent } from './agent-for';

const at = (agentId: string, day: string, agentUser: string | null = `u-${agentId}`) => ({
  agentId,
  agentUser,
  at: `2026-12-${day}T10:00:00+00:00`,
});

describe('lastAgent', () => {
  it('is the agent the buyer dealt with last', () => {
    expect(lastAgent([at('ann', '02'), at('bo', '20'), at('ann', '11')], 'buyer')).toBe('bo');
  });

  it('reads the times, not their text', () => {
    const early = { agentId: 'ann', agentUser: null, at: '2026-12-20T23:00:00-08:00' };
    const late = { agentId: 'bo', agentUser: null, at: '2026-12-21T06:00:00+00:00' };
    expect(lastAgent([early, late], 'buyer')).toBe('ann');
  });

  it('is never the buyer themself: an agent who opened their own list', () => {
    expect(lastAgent([at('me', '30', 'buyer'), at('ann', '02')], 'buyer')).toBe('ann');
    expect(lastAgent([at('me', '30', 'buyer')], 'buyer')).toBeNull();
  });

  it('is nobody for a buyer who has met no agent', () => {
    expect(lastAgent([], 'buyer')).toBeNull();
    expect(lastAgent([], null)).toBeNull();
  });
});
