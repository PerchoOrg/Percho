import { describe, expect, it } from 'vitest';
import { isSiteButton, pageKind, questionRows, siteSummary, taps, versionRows } from './activity';
import type { UsageRow } from './summary';

const ev = (
  install_id: string,
  type: string,
  payload: object,
  at = '2026-12-13T15:00:00Z',
): UsageRow => ({
  install_id,
  type,
  at,
  payload: { type, ...payload },
});

describe('questionRows', () => {
  it('counts each install once per question, by its last answer', () => {
    const rows = [
      ev('a', 'swipe', {
        cardType: 'tradeoff',
        cardId: 'to-drive',
        verdict: 'L',
        answer: 'Shorter drive',
      }),
      ev(
        'a',
        'swipe',
        { cardType: 'tradeoff', cardId: 'to-drive', verdict: 'R', answer: 'More space' },
        '2026-12-13T16:00:00Z',
      ),
      ev('b', 'swipe', {
        cardType: 'tradeoff',
        cardId: 'to-drive',
        verdict: 'R',
        answer: 'More space',
      }),
      ev('c', 'swipe', { cardType: 'tradeoff', cardId: 'q-why', verdict: 'L' }),
      ev('c', 'swipe', { cardType: 'community', cardId: 'x', verdict: 'R' }),
    ];
    expect(questionRows(rows)).toEqual([
      { id: 'to-drive', installs: 2, answers: [{ answer: 'More space', installs: 2 }] },
      { id: 'q-why', installs: 1, answers: [{ answer: 'left door (older build)', installs: 1 }] },
    ]);
  });
});

describe('versionRows', () => {
  it('reads each install from its newest open', () => {
    const rows = [
      ev('a', 'app_open', { version: '1.1.4', updateId: null }, '2026-12-10T00:00:00Z'),
      ev('a', 'app_open', { version: '1.2.0', updateId: 'u1' }, '2026-12-12T00:00:00Z'),
      ev('b', 'app_open', { version: '1.1.4', updateId: 'u2' }),
      ev('c', 'app_open', { version: '1.1.4', updateId: null }),
    ];
    expect(versionRows(rows)).toEqual([
      { version: '1.2.0', installs: 1 },
      { version: '1.1.4 · store bundle', installs: 1 },
      { version: '1.1.4', installs: 1 },
    ]);
  });
});

describe('taps', () => {
  it('counts what the rest of the page leaves out', () => {
    const t = taps([
      ev('a', 'share', {}),
      ev('a', 'share', {}),
      ev('a', 'share_sent', {}),
      ev('a', 'auth', { ok: false }),
      ev('a', 'auth', { ok: true }),
      ev('a', 'tutorial_end', { skipped: true }),
      ev('a', 'tutorial_end', { skipped: false }),
      ev('a', 'role_pick', { role: 'agent' }),
      ev('b', 'role_pick', { role: 'buyer' }),
      ev('b', 'explore_tap', {}),
    ]);
    expect(t).toMatchObject({
      shareOpened: 2,
      shareSent: 1,
      signInTries: 2,
      signInFailed: 1,
      tutorialsDone: 1,
      tutorialsSkipped: 1,
      agents: 1,
      buyers: 1,
      exploreTaps: 1,
      finderOpens: 0,
    });
  });
});

describe('site', () => {
  it('tells the site buttons from handed-out links', () => {
    expect(isSiteButton('landing-hero')).toBe(true);
    expect(isSiteButton('page-home')).toBe(true);
    expect(isSiteButton('share-royxue812')).toBe(false);
    expect(isSiteButton(null)).toBe(false);
  });

  it('groups place pages and counts a visit by its way in', () => {
    expect(pageKind('/c/vickery')).toBe('/c/…');
    expect(pageKind('/agents')).toBe('/agents');
    const row = (path: string, visit: string | null, extra: object = {}) => ({
      at: '2026-12-13T15:00:00Z',
      path,
      visit,
      referrer: null,
      source: null,
      phone: false,
      ...extra,
    });
    const s = siteSummary([
      row('/', 'v1', { referrer: 'www.google.com', phone: true }),
      row('/c/vickery', 'v1'),
      row('/agents', 'v2', { source: 'kw-stanley' }),
      row('/', null),
    ]);
    expect(s.views).toBe(4);
    expect(s.visits).toBe(3);
    expect(s.phoneShare).toBe(0.25);
    expect(s.pages[0]).toEqual(['/', 2]);
    expect(Object.fromEntries(s.from)).toEqual({
      'www.google.com': 1,
      '?s=kw-stanley': 1,
      'typed or bookmarked': 1,
    });
  });
});
