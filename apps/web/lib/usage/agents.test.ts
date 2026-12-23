import { describe, expect, it } from 'vitest';
import { type AgentActivity, type AgentRow, agentFunnel, agentSources, agentSteps } from './agents';

const agent = (slug: string, created_at: string): AgentRow => ({
  id: `id-${slug}`,
  user_id: `user-${slug}`,
  slug,
  name: slug,
  brokerage: null,
  created_at,
});

const NOTHING: AgentActivity = { shares: [], picks: [], spotlights: [], views: [], taps: [] };

describe('agentSources', () => {
  it('cuts a long slug to the 40 characters a source may have', () => {
    const [share, video] = agentSources('a'.repeat(60));
    expect(share).toBe(`share-${'a'.repeat(34)}`);
    expect(video).toBe(`video-${'a'.repeat(34)}`);
  });
});

describe('agentSteps', () => {
  it('lists the newest sign-up first, with nothing done', () => {
    const rows = agentSteps(
      [agent('old', '2026-12-01T10:00:00Z'), agent('new', '2026-12-20T10:00:00Z')],
      NOTHING,
    );
    expect(rows.map((r) => r.slug)).toEqual(['new', 'old']);
    expect(rows[0]).toMatchObject({ shares: 0, picksSent: 0, linkViews: 0, storeTaps: 0 });
  });

  it('gives each agent their own shares, lists, Spotlights, views and taps', () => {
    const [kim] = agentSteps([agent('kim', '2026-12-01T10:00:00Z')], {
      shares: [{ user_id: 'user-kim' }, { user_id: 'user-kim' }, { user_id: null }],
      picks: [
        { agent_id: 'id-kim', draft: false, sent_at: '2026-12-02', opened_at: '2026-12-03' },
        { agent_id: 'id-kim', draft: false, sent_at: '2026-12-02', opened_at: null },
        // A draft is not sent, whatever its dates say.
        { agent_id: 'id-kim', draft: true, sent_at: '2026-12-02', opened_at: '2026-12-03' },
        { agent_id: 'id-lee', draft: false, sent_at: '2026-12-02', opened_at: '2026-12-03' },
      ],
      spotlights: [
        { agent_id: 'id-kim', status: 'live' },
        { agent_id: 'id-kim', status: 'draft' },
      ],
      views: [{ source: 'share-kim' }, { source: 'share-kim' }, { source: 'share-kimberly' }],
      taps: [
        { source: 'share-kim' },
        { source: 'video-kim' },
        { source: 'landing' },
        { source: null },
      ],
    });
    expect(kim).toMatchObject({
      shares: 2,
      picksSent: 2,
      picksOpened: 1,
      spotlightsLive: 1,
      linkViews: 2,
      storeTaps: 2,
    });
  });
});

describe('agentFunnel', () => {
  it('counts a later step for the ones before it', () => {
    const rows = agentSteps(
      [
        agent('idle', '2026-12-01T10:00:00Z'),
        agent('sent', '2026-12-02T10:00:00Z'),
        agent('seen', '2026-12-03T10:00:00Z'),
        agent('tapped', '2026-12-04T10:00:00Z'),
      ],
      {
        ...NOTHING,
        shares: [{ user_id: 'user-sent' }],
        // Shared before signing in: no share event, and the views still count.
        views: [{ source: 'share-seen' }],
        taps: [{ source: 'video-tapped' }],
      },
    );
    expect(agentFunnel(rows)).toEqual({ signedUp: 4, sent: 3, opened: 2, tapped: 1 });
  });
});
