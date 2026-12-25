import { describe, expect, it } from 'vitest';
import type { Place } from './people';
import { questionWords, story } from './person-story';
import type { UsageRow } from './summary';

const windward: Place = { key: 'c1', kind: 'community', name: 'Windward', city: 'Alpharetta' };
const book = (ref: string) => (ref === 'c1' || ref === 'community/windward' ? windward : null);
let n = 0;
const row = (type: string, payload: Record<string, unknown> = {}): UsageRow => {
  n += 1;
  return {
    install_id: 'p',
    type,
    at: new Date(Date.UTC(2026, 11, 20, 15, 0, n)).toISOString(),
    payload: payload as UsageRow['payload'],
  };
};

describe('a visit told', () => {
  it('names places, adds up the cards passed and leaves the housekeeping out', () => {
    const got = story(
      [
        row('app_open', { cold: true }),
        row('screen_view', { path: '/feed' }),
        row('swipe', { cardId: 'x', cardType: 'community' }),
        row('film_watch', { filmId: 'x', playedMs: 900, durationMs: 60_000 }),
        row('swipe', { cardId: 'y', cardType: 'area' }),
        row('film_watch', { filmId: 'c1', playedMs: 41_200, durationMs: 88_000 }),
        row('explore_tap', { cardId: 'c1' }),
        row('screen_view', { path: '/community/windward' }),
        row('save', { id: 'c1', on: true }),
        row('swipe', { cardId: 'q-why', cardType: 'tradeoff', answer: 'Buying a home' }),
        row('search', { q: 'win', communities: 4 }),
        row('search', { q: 'windsor', communities: 0 }),
        row('screen_view', { path: '/saved' }),
        row('screen_view', { path: '/saved' }),
        row('app_background', { activeMs: 1 }),
      ],
      book,
    );
    expect(got.map((l) => l.text)).toEqual([
      'Opened the app',
      'Passed 2 cards',
      'Watched Windward — 41 of 88 s',
      'Opened Windward’s page',
      'Saved Windward',
      'Said “Buying a home” — why they are looking',
      'Searched “windsor” — nothing found',
      'Went to Saved',
    ]);
  });

  it('reads a question by its id where it has no words of its own', () => {
    expect(questionWords('to-trees-vs-new-streets')).toBe('trees vs new streets');
    expect(questionWords('q-budget')).toBe('budget');
  });
});
