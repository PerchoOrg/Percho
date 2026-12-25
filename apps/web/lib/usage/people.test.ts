import { describe, expect, it } from 'vitest';
import {
  type PersonRow,
  type Place,
  answers,
  cameBy,
  furthest,
  interests,
  lastScreen,
  ownerOf,
  peopleOf,
  placesThatHeld,
  refOf,
  replyHours,
  screenOf,
  searches,
  stepsOf,
  tallyOf,
  visits,
} from './people';

let clock = 0;
const row = (
  type: string,
  payload: Record<string, unknown> = {},
  over: Partial<PersonRow> = {},
): PersonRow => {
  clock += 1;
  return {
    install_id: 'phone-1',
    user_id: null,
    type,
    at: new Date(Date.UTC(2026, 11, 20, 15, 0, clock)).toISOString(),
    payload: payload as PersonRow['payload'],
    ...over,
  };
};
const windward: Place = { key: 'c1', kind: 'community', name: 'Windward', city: 'Alpharetta' };
const suwanee: Place = { key: 'suwanee-ga', kind: 'city', name: 'Suwanee', city: 'Suwanee' };
const book = (ref: string) =>
  ({
    c1: windward,
    'community/windward': windward,
    'slug/windward': windward,
    'city/suwanee-ga': suwanee,
  })[ref] ?? null;
const none = { joined: false, kept: false, asked: false };

describe('whose an event is', () => {
  it('joins what a phone did before its owner signed in, and keeps a second account apart', () => {
    const rows = [
      row('app_open'),
      row('app_open', {}, { user_id: 'ann' }),
      row('search', {}, { user_id: 'ann' }),
      row('app_open', {}, { user_id: 'bob' }),
      row('app_open', {}, { install_id: 'phone-2', user_id: 'ann' }),
      row('app_open', {}, { install_id: 'phone-3' }),
    ];
    expect(rows.map(ownerOf(rows))).toEqual(['ann', 'ann', 'ann', 'bob', 'ann', 'phone-3']);
    const ann = peopleOf(rows, book).find((p) => p.key === 'ann');
    expect(ann?.phones).toEqual(['phone-1', 'phone-2']);
    expect(ann?.rows).toHaveLength(4);
  });
});

describe('the place an event is about', () => {
  it('reads each way the app names one', () => {
    expect(refOf(row('film_watch', { filmId: 'area-city:suwanee-ga' }))).toBe('city/suwanee-ga');
    expect(refOf(row('film_watch', { filmId: 'community/windward' }))).toBe('community/windward');
    expect(refOf(row('swipe', { cardId: 'c1', cardType: 'community' }))).toBe('c1');
    expect(refOf(row('swipe', { cardId: 'q-why', cardType: 'tradeoff' }))).toBeNull();
    expect(refOf(row('screen_view', { path: '/community/windward?from=feed' }))).toBe(
      'community/windward',
    );
    expect(refOf(row('screen_view', { path: '/around/windward' }))).toBe('slug/windward');
    expect(refOf(row('screen_view', { path: '/feed' }))).toBeNull();
    expect(refOf(row('share_sent', { kind: 'city', target: 'suwanee-ga' }))).toBe(
      'city/suwanee-ga',
    );
  });

  it('adds a place up under one name, and puts what was kept first', () => {
    const got = interests(
      [
        row('film_watch', { filmId: 'city/suwanee-ga', playedMs: 90_000, durationMs: 90_000 }),
        row('film_watch', { filmId: 'c1', playedMs: 30_000, durationMs: 60_000 }),
        row('film_watch', { filmId: 'community/windward', playedMs: 6_000, durationMs: 60_000 }),
        row('explore_tap', { cardId: 'c1' }),
        row('screen_view', { path: '/community/windward' }),
        row('save', { id: 'c1', on: true }),
        row('film_watch', { filmId: 'gone', playedMs: 1, durationMs: 2 }),
      ],
      book,
    );
    expect(got.map((i) => i.place.name)).toEqual(['Windward', 'Suwanee']);
    expect(got[0]).toMatchObject({ watches: 2, watched: 0.5, opened: 1, saved: true });
  });

  it('forgets a save taken back, unless the database still has it', () => {
    const rows = [row('save', { id: 'c1', on: true }), row('save', { id: 'c1', on: false })];
    expect(interests(rows, book)[0]?.saved).toBe(false);
    expect(interests(rows, book, [windward])[0]?.saved).toBe(true);
  });
});

describe('how far somebody got', () => {
  it('counts each step on its own, with what the database knows', () => {
    const rows = [
      row('film_watch', { playedMs: 12_000 }),
      row('screen_view', { path: '/community/windward' }),
    ];
    expect([...stepsOf(rows, none)]).toEqual(['came', 'watched', 'opened']);
    expect(furthest(stepsOf(rows, none))).toBe('Opened places');
    expect(furthest(stepsOf(rows, { ...none, asked: true }))).toBe('Reached out');
    expect(furthest(stepsOf([row('app_open')], none))).toBe('Looked in');
  });
});

describe('visits', () => {
  it('ends one after half an hour of nothing, and takes the minutes the app counted', () => {
    const at = (m: number) => new Date(Date.UTC(2026, 11, 20, 15, m)).toISOString();
    const got = visits([
      row('app_open', {}, { at: at(0) }),
      row('app_background', { activeMs: 240_000 }, { at: at(5) }),
      row('app_open', {}, { at: at(50) }),
      row('screen_view', { path: '/feed' }, { at: at(53) }),
    ]);
    expect(got.map((v) => [v.rows.length, v.minutes])).toEqual([
      [2, 3],
      [2, 4],
    ]);
  });
});

describe('what they said, typed and saw', () => {
  it('keeps the last answer to each question', () => {
    const said = answers([
      row('swipe', { cardType: 'tradeoff', cardId: 'q-why', answer: 'Renting' }),
      row('swipe', { cardType: 'tradeoff', cardId: 'q-why', answer: 'Buying a home' }),
      row('swipe', { cardType: 'community', cardId: 'c1', answer: '' }),
    ]);
    expect([...said]).toEqual([['q-why', 'Buying a home']]);
  });

  it('drops a search its next one goes on from', () => {
    const got = searches([
      row('search', { q: 'win', communities: 9 }),
      row('search', { q: 'Windward', communities: 1 }),
      row('search', { q: 'zzz' }),
    ]);
    expect(got.map((s) => [s.q, s.places])).toEqual([
      ['zzz', 0],
      ['Windward', 1],
    ]);
  });

  it('names screens, an agent’s tools apart', () => {
    expect(screenOf('/')).toBe('Feed');
    expect(screenOf('/community/windward')).toBe('A community’s page');
    expect(screenOf('/agent/picks/new')).toBe('Agent: Community Picks');
    expect(screenOf('/agent')).toBe('Agent tab');
    expect(screenOf('/compare-communities')).toBe('Compare');
    expect(
      lastScreen([row('screen_view', { path: '/feed' }), row('screen_view', { path: '/auth' })]),
    ).toBe('Sign in');
    expect(cameBy([row('link_open', { path: 'https://www.percho.co/c/windward' })])).toBe(
      '/c/windward',
    );
  });
});

describe('everyone together', () => {
  it('ranks places by how many they held, not by plays', () => {
    const a = { install_id: 'a' };
    const b = { install_id: 'b' };
    const people = peopleOf(
      [
        row('screen_view', { path: '/community/windward' }, a),
        row('film_watch', { filmId: 'c1', playedMs: 50_000, durationMs: 60_000 }, b),
        row('save', { id: 'city/suwanee-ga', on: true }, b),
        row('film_watch', { filmId: 'city/suwanee-ga', playedMs: 1_000, durationMs: 60_000 }, a),
      ],
      book,
    );
    expect(
      placesThatHeld(people).map((h) => [h.place.name, h.people, h.half, h.opened, h.kept]),
    ).toEqual([
      ['Windward', 2, 1, 1, 0],
      ['Suwanee', 1, 0, 0, 1],
    ]);
    expect(tallyOf(['x', null, 'y', 'y'])).toEqual([
      ['y', 2],
      ['x', 1],
    ]);
  });
});

describe('how fast an agent writes back', () => {
  it('times the first message left waiting, and says nothing with no answer', () => {
    const m = (sender: string, hour: number, thread_id = 't') => ({
      thread_id,
      sender,
      created_at: new Date(Date.UTC(2026, 11, 20, hour)).toISOString(),
    });
    expect(replyHours([m('agent', 0), m('buyer', 1), m('buyer', 2), m('agent', 5)])).toBe(4);
    expect(replyHours([m('buyer', 1), m('agent', 2, 'other')])).toBeNull();
  });
});
