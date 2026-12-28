import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { orderOf, putFirst } from '@/lib/review/order';
import { describe, expect, it } from 'vitest';
import { LINE_GAP_S } from './line-room';
import { WORDS_PER_SECOND } from './pace';
import { reorderedFilm } from './reorder';

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
const shot = (photo_id: string, duration_s: number, more: object = {}) => ({
  photo_id,
  duration_s,
  bucket: 'outdoor',
  ...more,
});
const film = {
  shots: [
    shot('gate', 4.6, { stop: 1 }),
    shot('homes', 4.1, { stop: 1 }),
    shot('school', 5.7, { stop: 2 }),
    shot('park', 3.3, { stop: 3 }),
    shot('trail', 3.3, { stop: 3 }),
    shot('pond', 3.7, { stop: 3 }),
  ],
  segments: [
    { index: 0, text: words(16), startClip: 0, endClip: 1, startS: 0, endS: 7.7, facts: [1] },
    { index: 1, text: words(11), startClip: 2, endClip: 2, startS: 7.7, endS: 12.4 },
    { index: 2, text: words(19), startClip: 3, endClip: 5, startS: 12.4, endS: 21.2 },
  ],
};
const order = orderOf({
  shots: film.shots.map((s) => ({ photoId: s.photo_id })),
  groups: film.segments.map((s) => ({ say: s.text, from: s.startClip + 1, to: s.endClip + 1 })),
});
const put = (o: typeof order) => {
  const out = reorderedFilm(film, o);
  if (!out) throw new Error('not an order of the film');
  return out;
};

describe('a film put in another order', () => {
  it('is the film it was when nothing moved', () => {
    const out = put(order);
    expect(out.shots).toEqual(film.shots);
    expect(out.segments.map((s) => [s.startClip, s.endClip])).toEqual([
      [0, 1],
      [2, 2],
      [3, 5],
    ]);
  });

  it('keeps every word and every fact, and lays each line over the photos it has now', () => {
    const out = put(putFirst(order, 'pond'));
    expect(out.shots.map((s) => `${s.photo_id} ${s.stop}`)).toEqual([
      'pond 1',
      'gate 1',
      'homes 1',
      'school 2',
      'park 3',
      'trail 3',
    ]);
    expect(out.segments.map((s) => [s.index, s.startClip, s.endClip, s.text])).toEqual([
      [0, 0, 2, film.segments[0]?.text],
      [1, 3, 3, film.segments[1]?.text],
      [2, 4, 5, film.segments[2]?.text],
    ]);
    expect(out.segments[0]).toMatchObject({ facts: [1], startS: 0 });
    expect(out.sections.map((s) => [s.index, s.startClip, s.endClip])).toEqual([
      [0, 0, 2],
      [1, 3, 3],
      [2, 4, 5],
    ]);
  });

  it('holds the photos of a line that gained or lost one for as long as its words take, and no others', () => {
    const out = put(putFirst(order, 'pond'));
    const held = (from: number, to: number) =>
      out.shots.slice(from, to + 1).reduce((n, s) => n + s.duration_s - TOUR_XFADE_S, 0);
    const spoken = (n: number) => n / WORDS_PER_SECOND + LINE_GAP_S;
    expect(held(0, 2)).toBeGreaterThanOrEqual(spoken(16) - 0.05);
    expect(held(4, 5) + TOUR_XFADE_S).toBeGreaterThanOrEqual(spoken(19) - 0.05);
    expect(out.shots[3]?.duration_s).toBe(5.7);
  });

  it('moves a line whose only photo moved, and times the film again', () => {
    const out = put(putFirst(order, 'school'));
    expect(out.segments.map((s) => s.text)).toEqual([1, 0, 2].map((i) => film.segments[i]?.text));
    expect(out.segments.map((s) => s.index)).toEqual([0, 1, 2]);
    expect(out.segments[1]?.startS).toBe(out.segments[0]?.endS);
  });

  it('leaves a clip made before at the length it was made', () => {
    const clip = {
      ...film,
      shots: film.shots.map((s) =>
        s.photo_id === 'pond' ? { ...s, duration_s: 5, clip_s: 5, engine: 'seedance' } : s,
      ),
    };
    expect(reorderedFilm(clip, putFirst(order, 'pond'))?.shots[0]).toMatchObject({
      photo_id: 'pond',
      duration_s: 5,
    });
  });

  it('is refused when the order is not of this film', () => {
    expect(reorderedFilm(film, order.slice(1))).toBeNull();
  });
});
