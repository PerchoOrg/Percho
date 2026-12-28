import { orderOf, putFirst } from '@/lib/review/order';
import { describe, expect, it } from 'vitest';
import { type FilmPhoto, buildCityFilm } from './film';
import { type FilmScript, filmScriptSchema } from './film-draft';
import { reorderedCityFilm } from './reorder';

const id = (n: number) => `${n}`.repeat(8);
const photo = (n: number): FilmPhoto => ({
  id: `${id(n)}-0000-4000-8000-000000000000`,
  poiId: `poi-${n}`,
  poiName: `Place ${n}`,
  bucket: 'civic',
  width: 1600,
  height: 1000,
  seedanceReady: n === 7,
});
const card = (big: string) => ({ type: 'stat' as const, big, label: 'what it counts' });
const say = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
const script: FilmScript = {
  signature: 'Golf',
  lines: [
    {
      say: `One ${say(18)}.`,
      chapter: 'overview',
      shots: [{ photo: id(1), label: 'Depot' }, { photo: id(2) }],
    },
    { say: `Two ${say(18)}.`, chapter: 'signature', shots: [{ photo: id(3) }] },
    {
      say: `Three ${say(20)}.`,
      chapter: 'homes',
      shots: [
        { photo: id(4), callout: card('$350,600') },
        { photo: id(5), callout: card('71%'), weight: 2 },
      ],
    },
    {
      say: `Four ${say(20)}.`,
      chapter: 'commute',
      shots: [{ photo: id(6) }, { photo: id(7) }, { photo: id(8) }],
    },
    { say: `Five ${say(20)}.`, chapter: 'schools', shots: [{ photo: id(9), label: 'High' }] },
  ],
};
// As `plan` leaves it: timed, then directed.
const plan = buildCityFilm({
  profile: { film: script },
  photos: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(photo),
});
const shots = plan.shots.map((s, i) => ({
  ...s,
  move: s.engine === 'seedance' ? null : `move-${i}`,
}));
const film = { shots, segments: plan.segments, script };
const order = orderOf({
  shots: shots.map((s) => ({ photoId: s.photo_id })),
  groups: plan.segments.map((s) => ({ say: s.text, from: s.startClip + 1, to: s.endClip + 1 })),
});
const full = (n: number) => photo(n).id;
const put = (o: typeof order) => {
  const out = reorderedCityFilm(film, o);
  if (!out) throw new Error('not an order of the film');
  return out;
};
const brief = (out: ReturnType<typeof put>) =>
  out.shots.map(
    (s) => `${s.photo_id[0]} ${s.bucket}${s.callout?.type === 'stat' ? ` ${s.callout.big}` : ''}`,
  );

describe('a city’s film put in another order', () => {
  it('is the film it was when nothing moved', () => {
    const out = put(order);
    expect(out.shots).toEqual(shots);
    expect(out.segments).toEqual(plan.segments);
    expect(out.script).toEqual(script);
    expect(out.seconds).toBeCloseTo(plan.seconds);
  });

  it('keeps the part and the cards with the line, and what is the photo’s with the photo', () => {
    const out = put(putFirst(order, full(4)));
    expect(brief(out)).toEqual([
      '4 overview',
      '1 overview',
      '2 overview',
      '3 signature',
      '5 homes $350,600',
      '6 commute',
      '7 commute',
      '8 commute',
      '9 schools',
    ]);
    expect(out.shots[0]).toMatchObject({ move: 'move-3', poi_id: 'poi-4', sort_order: 0 });
    expect(out.shots[1]).toMatchObject({ move: 'move-0', label: 'Depot' });
    expect(out.shots[3]).toMatchObject({ bucket_label: 'Golf' });
    expect('callout' in (out.shots[0] ?? {})).toBe(false);
  });

  it('writes the script as the plan is, so planning it again gives the same film', () => {
    for (const o of [
      putFirst(order, full(4)),
      putFirst(order, full(9)),
      putFirst(order, full(7)),
    ]) {
      const out = put(o);
      expect(filmScriptSchema.safeParse(out.script).success).toBe(true);
      const again = buildCityFilm({
        profile: { film: out.script },
        photos: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(photo),
      });
      expect(again.problems).toEqual([]);
      expect(again.shots.map((s) => [s.photo_id, s.bucket, s.callout, s.engine])).toEqual(
        out.shots.map((s) => [s.photo_id, s.bucket, s.callout, s.engine]),
      );
      expect(again.segments.map((s) => [s.text, s.startClip, s.endClip])).toEqual(
        out.segments.map((s) => [s.text, s.startClip, s.endClip]),
      );
    }
  });

  it('times a line that gained or lost a photo for its words, and no other', () => {
    const out = put(putFirst(order, full(4)));
    const alone = (k: number, n: number) => {
      const line = out.script.lines[k];
      if (!line) throw new Error('no such line');
      expect(line.shots).toHaveLength(n);
      return buildCityFilm({
        profile: { film: { lines: [line] } },
        photos: [1, 2, 3, 4, 5].map(photo),
      }).shots.map((s) => s.duration_s);
    };
    expect(out.shots.slice(0, 3).map((s) => s.duration_s)).toEqual(alone(0, 3));
    expect(out.shots.slice(4, 5).map((s) => s.duration_s)).toEqual(alone(2, 1));
    expect(out.shots.slice(5).map((s) => s.duration_s)).toEqual(
      shots.slice(5).map((s) => s.duration_s),
    );
  });

  it('leaves a paid clip the length it was made at', () => {
    const out = put(putFirst(order, full(7)));
    expect(out.shots[0]).toMatchObject({ engine: 'seedance', duration_s: 4 });
  });

  it('numbers the lines anew, each over its own photos, and times the film again', () => {
    const out = put(putFirst(order, full(9)));
    expect(
      out.segments.map((s) => [s.index, s.text.split(' ')[0], s.startClip, s.endClip]),
    ).toEqual([
      [0, 'Five', 0, 0],
      [1, 'One', 1, 2],
      [2, 'Two', 3, 3],
      [3, 'Three', 4, 5],
      [4, 'Four', 6, 8],
    ]);
    expect(out.segments[1]?.startS).toBe(out.segments[0]?.endS);
    expect(out.segments[4]?.endS).toBeCloseTo(out.shots.reduce((n, s) => n + s.duration_s, 0));
  });

  it('is refused when the order is not of this film, when a line would hold five, and when the script has changed', () => {
    expect(reorderedCityFilm(film, order.slice(1))).toBeNull();
    const five = order.flatMap((l) =>
      l.line === 0
        ? [{ line: 0, photos: [...l.photos, full(4), full(7), full(8)] }]
        : [{ ...l, photos: l.photos.filter((p) => ![full(4), full(7), full(8)].includes(p)) }],
    );
    expect(reorderedCityFilm(film, five)).toBeNull();
    const swapped = {
      ...script,
      lines: script.lines.map((l, i) => (i === 1 ? { ...l, shots: [{ photo: 'abcdabcd' }] } : l)),
    };
    expect(reorderedCityFilm({ ...film, script: swapped }, order)).toBeNull();
  });
});
