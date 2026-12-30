import { describe, expect, it } from 'vitest';
import {
  ago,
  citiesAmong,
  levelOf,
  narrow,
  pageOf,
  queueHref,
  readParams,
  stamp,
} from './queue-view';

const board = (name: string, over: Partial<Parameters<typeof narrow>[0][number]> = {}) => ({
  name,
  level: 'community' as const,
  city: 'Suwanee',
  since: '2026-12-24T10:00:00Z',
  heldBy: null,
  ...over,
});

describe('the queue as asked for', () => {
  it('takes a board’s level from its kind (phase1303)', () => {
    expect(levelOf('area')).toBe('area');
    expect(levelOf('city', 'city:suwanee-ga')).toBe('city');
    expect(levelOf('city', null)).toBe('city');
    expect(levelOf('community', null)).toBe('community');
  });

  it('still reads a row left in `cities` from before areas had their own table as an area', () => {
    expect(levelOf('city', 'area:greater-atlanta-ga')).toBe('area');
  });

  it('reads an address, and falls back on anything it does not know', () => {
    expect(readParams({})).toMatchObject({ q: 'review', view: 'list', sort: 'new', page: 1 });
    expect(readParams({ q: 'nope', page: '-3', level: 'county' })).toMatchObject({
      q: 'review',
      page: 1,
      level: undefined,
    });
  });

  it('writes the address back, and starts again at page one when anything else changes', () => {
    const now = readParams({ q: 'show', city: 'Johns Creek', page: '3' });
    expect(queueHref(now, { page: 4 })).toBe('/review?q=show&city=Johns+Creek&page=4');
    expect(queueHref(now, { sort: 'old' })).toBe('/review?q=show&city=Johns+Creek&sort=old');
    expect(queueHref(now, { city: undefined })).toBe('/review?q=show');
  });

  it('has two kinds on show, the films first; the other queues have none (phase1546)', () => {
    expect(readParams({ q: 'show' }).of).toBe('video');
    const basic = readParams({ q: 'show', of: 'basic', page: '2' });
    expect(queueHref(basic, { page: 3 })).toBe('/review?q=show&of=basic&page=3');
    expect(queueHref(basic, { q: 'review' })).toBe('/review?q=review');
  });

  it('narrows by level, city and name', () => {
    const items = [
      board('Morningview'),
      board('Suwanee', { level: 'city' }),
      board('Windward', { city: 'Alpharetta' }),
    ];
    expect(narrow(items, readParams({ level: 'city' })).map((i) => i.name)).toEqual(['Suwanee']);
    expect(narrow(items, readParams({ city: 'Suwanee' }))).toHaveLength(2);
    expect(narrow(items, readParams({ name: 'WIND' })).map((i) => i.name)).toEqual(['Windward']);
  });

  it('sorts by when each came in, and puts the ones someone holds last', () => {
    const items = [
      board('old', { since: '2026-12-20T00:00:00Z' }),
      board('held', { since: '2026-12-25T00:00:00Z', heldBy: 'Vivian' }),
      board('new', { since: '2026-12-24T00:00:00Z' }),
    ];
    expect(narrow(items, readParams({})).map((i) => i.name)).toEqual(['new', 'old', 'held']);
    expect(narrow(items, readParams({ sort: 'old' })).map((i) => i.name)).toEqual([
      'old',
      'new',
      'held',
    ]);
  });

  it('counts the cities, an area having none', () => {
    expect(
      citiesAmong([{ city: 'Suwanee' }, { city: null }, { city: 'Duluth' }, { city: 'Suwanee' }]),
    ).toEqual([
      ['Duluth', 1],
      ['Suwanee', 2],
    ]);
  });

  it('cuts pages, and a page past the end is the last', () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    expect(pageOf(items, 3)).toEqual({ page: 3, pages: 3, items: [20, 21, 22] });
    expect(pageOf(items, 9).page).toBe(3);
    expect(pageOf([], 1)).toEqual({ page: 1, pages: 1, items: [] });
  });

  it('says when a board came in: the hour in Eastern time, and how long ago', () => {
    const at = '2026-12-25T00:12:00Z';
    const plus = (minutes: number) => Date.parse(at) + minutes * 60_000;
    expect(stamp(at)).toBe('Dec 24, 7:12 PM');
    expect(ago(at, plus(0))).toBe('just now');
    expect(ago(at, plus(45))).toBe('45 min ago');
    expect(ago(at, plus(5 * 60))).toBe('5 h ago');
    expect(ago(at, plus(3 * 24 * 60))).toBe('3 d ago');
  });
});
