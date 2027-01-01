import { usdPrice } from '@percho/shared/money';
import { describe, expect, it } from 'vitest';
import { agentPush, answersPush, buyerPush, buyerPushes, homesWords } from './push';

const wc = { id: 'h1', price: 649_000, community: 'White Columns' };
const sl = { id: 'h2', price: 712_000, community: 'Sugarloaf' };
const sw = { id: 'h3', price: 1_250_000, community: 'St Ives' };

describe('words', () => {
  it('prints prices short', () => {
    expect(usdPrice(649_000)).toBe('$649K');
    expect(usdPrice(1_250_000)).toBe('$1.25M');
    expect(usdPrice(2_000_000)).toBe('$2M');
  });

  it('names two homes and counts the rest', () => {
    expect(homesWords([wc])).toBe('White Columns $649K');
    expect(homesWords([wc, sl])).toBe('White Columns $649K and Sugarloaf $712K');
    expect(homesWords([wc, sl, sw])).toBe('White Columns $649K, Sugarloaf $712K and 1 more');
  });

  it('tells the agent and opens the screen that sends them', () => {
    expect(agentPush({ pickId: 'p1', clientName: 'Lily & Tom', homes: [wc, sl] })).toEqual({
      title: '2 new homes for Lily & Tom',
      body: 'White Columns $649K and Sugarloaf $712K, in budget. You choose what to send.',
      path: '/agent/picks/send?id=p1',
      thread: 'p1',
    });
    expect(agentPush({ pickId: 'p1', clientName: 'Lily', homes: [wc] }).title).toBe(
      'A new home for Lily',
    );
  });

  it('tells the buyer and opens their picks', () => {
    expect(buyerPush({ pickId: 'p1', code: 'abc', agentName: 'Jane Doe', homes: [wc] })).toEqual({
      title: 'New home in your budget in White Columns, $649K',
      body: 'In the picks from Jane Doe.',
      path: '/picks/abc',
      thread: 'p1',
    });
    const many = buyerPush({ pickId: 'p1', code: 'abc', agentName: 'Jane Doe', homes: [wc, sl] });
    expect(many.title).toBe('2 new homes in your budget');
    expect(many.body).toBe('White Columns $649K and Sugarloaf $712K. In the picks from Jane Doe.');
  });

  it('tells the buyer of no budget where the list names none', () => {
    const p = { pickId: 'p1', code: 'abc', agentName: 'Jane Doe', any: true };
    expect(buyerPush({ ...p, homes: [wc] }).title).toBe('New home in White Columns, $649K');
    expect(buyerPush({ ...p, homes: [wc, sl] }).title).toBe('2 new homes');
  });

  it('carries no emoji', () => {
    const all = [
      agentPush({ pickId: 'p', clientName: 'A', homes: [wc, sl, sw] }),
      buyerPush({ pickId: 'p', code: 'c', agentName: 'B', homes: [wc, sl, sw] }),
    ];
    for (const m of all) expect(`${m.title}${m.body}`).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('buyerPushes', () => {
  const inBudget = new Map([
    ['p1', [wc, sl]],
    ['p2', [sw]],
  ]);
  const users = new Map<string, string | null>([
    ['u1', 'Lily@Example.com'],
    ['u2', 'tom@example.com'],
  ]);

  it('pushes a follower the homes neither mailed nor pushed, matched by email', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [{ pick_id: 'p1', email: 'lily@example.com', told: ['h1'], stopped_at: null }],
      claims: [],
      told: [],
    });
    expect(plans).toEqual([
      { pickId: 'p1', userId: 'u1', homes: [sl], told: ['h2'], before: null },
    ]);
  });

  it('does not push again what was pushed', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [{ pick_id: 'p1', email: 'lily@example.com', told: [], stopped_at: null }],
      claims: [],
      told: [{ pick_id: 'p1', user_id: 'u1', told: ['h1', 'h2'] }],
    });
    expect(plans).toEqual([]);
  });

  it('starts a list opened in the app from its homes now, pushing nothing', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [],
      claims: [{ pick_id: 'p2', user_id: 'u2' }],
      told: [],
    });
    expect(plans).toEqual([{ pickId: 'p2', userId: 'u2', homes: [], told: ['h3'], before: null }]);
  });

  it('pushes a list opened in the app what came after', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [],
      claims: [{ pick_id: 'p1', user_id: 'u2' }],
      told: [{ pick_id: 'p1', user_id: 'u2', told: ['h1'] }],
    });
    expect(plans).toEqual([
      { pickId: 'p1', userId: 'u2', homes: [sl], told: ['h1', 'h2'], before: ['h1'] },
    ]);
  });

  it('one plan when a buyer both follows and opened a list', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [{ pick_id: 'p1', email: 'lily@example.com', told: [], stopped_at: null }],
      claims: [{ pick_id: 'p1', user_id: 'u1' }],
      told: [],
    });
    expect(plans).toHaveLength(1);
    expect(plans[0]?.homes).toEqual([wc, sl]);
  });

  it('skips a stopped follow, a closed or draft list, and people with no device', () => {
    const plans = buyerPushes({
      inBudget,
      users,
      follows: [
        { pick_id: 'p1', email: 'lily@example.com', told: [], stopped_at: '2026-12-10T00:00:00Z' },
        { pick_id: 'p1', email: 'nobody@example.com', told: [], stopped_at: null },
      ],
      claims: [
        { pick_id: 'p1', user_id: 'u1' },
        { pick_id: 'closed', user_id: 'u2' },
        { pick_id: 'p1', user_id: 'u9' },
      ],
      told: [{ pick_id: 'p1', user_id: 'u1', told: [] }],
    });
    expect(plans).toEqual([]);
  });
});

describe('answersPush', () => {
  it('counts the answers and opens the list', () => {
    expect(
      answersPush({ pickId: 'p1', clientName: 'Lily & Tom', liked: 3, maybe: 2, passed: 1 }),
    ).toEqual({
      title: 'Lily & Tom sent you their shortlist',
      body: '3 liked · 2 maybe · 1 not for them',
      path: '/agent/picks/p1',
      thread: 'p1',
    });
  });
});
