import { filmScriptSchema } from '@/lib/cities/film-draft';
import { describe, expect, it } from 'vitest';
import {
  CITY_LINE_MAX,
  type Order,
  arranged,
  cardsOver,
  isOrderOf,
  lineMax,
  movable,
  movePhoto,
  orderKey,
  orderOf,
  packOrders,
  putFirst,
  unpackOrders,
} from './order';

// Three lines: two photos, one, three.
const board = {
  id: 'b1',
  kind: 'community',
  stale: false,
  shots: ['gate', 'homes', 'school', 'park', 'trail', 'pond'].map((photoId, i) => ({
    n: i + 1,
    photoId,
  })),
  groups: [
    { say: 'Here it is.', from: 1, to: 2 },
    { say: 'The school.', from: 3, to: 3 },
    { say: 'The park.', from: 4, to: 6 },
  ],
};
const order = orderOf(board);
const seen = (o: Order) => o.map((l) => `${l.line}:${l.photos.join('+')}`).join(' ');

describe('a photo moved on a board', () => {
  it('goes under the line of the photo it is dropped beside, on the side it was dropped', () => {
    expect(seen(movePhoto(order, 'pond', { photo: 'gate', side: 'after' }))).toBe(
      '0:gate+pond+homes 1:school 2:park+trail',
    );
    expect(seen(movePhoto(order, 'park', { photo: 'pond', side: 'after' }))).toBe(
      '0:gate+homes 1:school 2:trail+pond+park',
    );
    // At the seam between two lines, the photo it is beside says which.
    expect(seen(movePhoto(order, 'gate', { photo: 'park', side: 'before' }))).toBe(
      '0:homes 1:school 2:gate+park+trail+pond',
    );
  });

  it('takes its line along when it is the only one under it', () => {
    expect(seen(movePhoto(order, 'school', { photo: 'gate', side: 'before' }))).toBe(
      '1:school 0:gate+homes 2:park+trail+pond',
    );
    expect(seen(movePhoto(order, 'school', { photo: 'pond', side: 'after' }))).toBe(
      '0:gate+homes 2:park+trail+pond 1:school',
    );
    // Dropped in the middle of a line, it lands at the nearer end, never inside it.
    expect(seen(movePhoto(order, 'school', { photo: 'trail', side: 'after' }))).toBe(
      '0:gate+homes 2:park+trail+pond 1:school',
    );
  });

  it('changes nothing when dropped on itself or on a photo that is not there', () => {
    expect(movePhoto(order, 'gate', { photo: 'gate', side: 'after' })).toBe(order);
    expect(movePhoto(order, 'gate', { photo: 'gone', side: 'after' })).toBe(order);
  });

  it('is made the first with one tap, under the opening line', () => {
    expect(seen(putFirst(order, 'pond'))).toBe('0:pond+gate+homes 1:school 2:park+trail');
    expect(putFirst(order, 'gate')).toBe(order);
  });
});

describe('a board in the order it was put', () => {
  it('is numbered anew, each photo with the number it came with and the line it is under now', () => {
    const { shots, groups } = arranged(board, putFirst(order, 'pond'));
    expect(shots.map((s) => `${s.n}<${s.was} ${s.photoId}`)).toEqual([
      '1<6 pond',
      '2<1 gate',
      '3<2 homes',
      '4<3 school',
      '5<4 park',
      '6<5 trail',
    ]);
    expect(groups).toEqual([
      { say: 'Here it is.', from: 1, to: 3 },
      { say: 'The school.', from: 4, to: 4 },
      { say: 'The park.', from: 5, to: 6 },
    ]);
  });

  it('is an order of the board only with each line and each photo once, and no line bare', () => {
    expect(isOrderOf(putFirst(order, 'pond'), board)).toBe(true);
    expect(isOrderOf(order.slice(1), board)).toBe(false);
    expect(isOrderOf([{ line: 0, photos: ['gate', 'gate'] }, ...order.slice(1)], board)).toBe(
      false,
    );
    expect(
      isOrderOf(
        [
          { line: 0, photos: ['gate', 'homes', 'school'] },
          { line: 1, photos: [] },
          ...order.slice(2),
        ],
        board,
      ),
    ).toBe(false);
  });

  it('is for a board that still shows its film', () => {
    expect(movable(board)).toBe(true);
    expect(movable({ ...board, stale: true })).toBe(false);
  });
});

describe('a city’s board', () => {
  const city = {
    ...board,
    kind: 'city',
    shots: board.shots.map((s) => ({
      ...s,
      card: s.photoId === 'homes' ? '71% · own' : s.photoId === 'gate' ? '$350,600 · value' : null,
      group: 'homes' as const,
    })),
    groups: board.groups.map((g, i) => ({
      ...g,
      part: (['homes', 'schools', 'life'] as const)[i],
    })),
  };
  const view = (o: Order) =>
    arranged(city, o).shots.map((s) => `${s.photoId} ${s.group} ${s.card ?? '-'}`);

  it('puts a moved photo in the part of the film it landed in, and leaves the cards with their words', () => {
    expect(view(movePhoto(order, 'park', { photo: 'gate', side: 'before' }))).toEqual([
      'park homes $350,600 · value',
      'gate homes 71% · own',
      'homes homes -',
      'school schools -',
      'trail life -',
      'pond life -',
    ]);
    expect(view(movePhoto(order, 'gate', { photo: 'homes', side: 'after' })).slice(0, 2)).toEqual([
      'homes homes $350,600 · value',
      'gate homes 71% · own',
    ]);
  });

  it('says which card has no photo left', () => {
    const o = movePhoto(order, 'gate', { photo: 'pond', side: 'after' });
    expect(view(o)[0]).toBe('homes homes $350,600 · value');
    expect(arranged(city, o).left).toEqual(['71% · own']);
    expect(arranged(city, order).left).toEqual([]);
  });

  it('puts no fifth photo under a line, which is what its script holds', () => {
    const most = lineMax(city);
    expect(most).toBe(CITY_LINE_MAX);
    const four = movePhoto(order, 'gate', { photo: 'park', side: 'before' }, most);
    expect(four[2]?.photos).toHaveLength(4);
    expect(movePhoto(four, 'homes', { photo: 'park', side: 'before' }, most)).not.toBe(four);
    const three = { line: 0, photos: ['a', 'b'] };
    const full = [three, { line: 1, photos: ['c', 'd', 'e', 'f'] }];
    expect(movePhoto(full, 'a', { photo: 'c', side: 'before' }, most)).toBe(full);
    expect(movePhoto(full, 'a', { photo: 'c', side: 'before' }, lineMax(board))).not.toBe(full);
    const script = (n: number) => ({
      lines: Array.from({ length: 4 }, () => ({
        say: 'A line.',
        shots: Array.from({ length: n }, () => ({ photo: '0123abcd' })),
      })),
    });
    expect(filmScriptSchema.safeParse(script(CITY_LINE_MAX)).success).toBe(true);
    expect(filmScriptSchema.safeParse(script(CITY_LINE_MAX + 1)).success).toBe(false);
  });
});

describe('a line’s number cards over the photos it has now', () => {
  it('keep their order and their place in the line’s time', () => {
    expect(cardsOver(['a', 'b'], 2).on).toEqual(['a', 'b']);
    expect(cardsOver(['a', 'b'], 3).on).toEqual(['a', 'b', null]);
    expect(cardsOver([null, 'b'], 4).on).toEqual([null, null, 'b', null]);
    expect(cardsOver([null, null, 'c'], 2).on).toEqual([null, 'c']);
    expect(cardsOver(['a', null, 'c'], 2).on).toEqual(['a', 'c']);
    expect(cardsOver([null, 'b', 'c'], 2)).toEqual({ on: ['b', 'c'], left: [] });
    expect(cardsOver(['a', 'b', 'c'], 2)).toEqual({ on: ['a', 'b'], left: ['c'] });
    expect(cardsOver([null, 'b'], 1)).toEqual({ on: ['b'], left: [] });
  });
});

describe('orders kept in the browser', () => {
  it('come back as they were, past anything malformed', () => {
    const all = new Map([[orderKey(board), putFirst(order, 'pond')]]);
    expect(unpackOrders(packOrders(all))).toEqual(all);
    expect(unpackOrders('{')).toEqual(new Map());
    expect(unpackOrders('[["b1",[{"line":"0","photos":["a"]}]]]')).toEqual(new Map());
  });

  it('are not a board’s once its photos have changed', () => {
    const changed = { ...board, shots: arranged(board, putFirst(order, 'pond')).shots };
    expect(orderKey(changed)).not.toBe(orderKey(board));
  });
});
