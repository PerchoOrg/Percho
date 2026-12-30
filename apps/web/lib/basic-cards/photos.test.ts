import { describe, expect, it } from 'vitest';
import {
  type Found,
  type Gallery,
  type Landmark,
  coverFirst,
  enough,
  forSheet,
  landmarkPhotoOk,
  likeliestFirst,
  nearestLandmarks,
  ownPhotos,
  readCheck,
  readSheet,
  shortlist,
} from './photos';

const gallery = (id: string, labels: (string | null)[], over: Partial<Gallery> = {}): Gallery => ({
  id,
  date: '2026-01-01',
  office: 'An Office',
  address: `${id} Oak St`,
  features: 'Clubhouse,Pool',
  shots: labels.map((label, i) => ({ url: `${id}/${i}`, order: i, label })),
  ...over,
});
const found = (kind: Found['kind'], score = 0.9, over: Partial<Found> = {}): Found => ({
  kind,
  score,
  sign: null,
  listing: 'a',
  office: null,
  shot: { url: `${kind}-${score}`, order: 1, label: null },
  ...over,
});

describe('which galleries are opened', () => {
  it('opens the ones labelled for the community first, a home listed twice once, and leaves its rooms out', () => {
    const plain = gallery('plain', [null, null, null]);
    const labelled = gallery('labelled', ['Community', 'Kitchen', null]);
    const twice = gallery('again', [null], { address: 'PLAIN Oak St' });
    const out = likeliestFirst([plain, twice, labelled]);
    expect(out.map((g) => g.id)).toEqual(['labelled', 'plain']);
    expect(out[0]?.shots.map((s) => s.label)).toEqual(['Community', null]);
  });

  it('reads the front and the end of a long one', () => {
    const shots = gallery('long', Array(50).fill(null)).shots;
    const on = forSheet(shots).map((s) => s.order);
    expect(on).toHaveLength(30);
    expect(on.slice(0, 5)).toEqual([0, 1, 2, 3, 24]);
    expect(on.at(-1)).toBe(49);
  });

  it('stops at three kinds, one of them unusual', () => {
    expect(enough([found('pool'), found('courts'), found('green')])).toBe(false);
    expect(enough([found('pool'), found('courts'), found('entrance')])).toBe(true);
    expect(enough([found('pool'), found('courts'), found('entrance', 0.4)])).toBe(false);
  });
});

describe('which photographs the card shows', () => {
  it('drops a number not on the sheet and a kind not asked for', () => {
    const g = gallery('a', [null, null]);
    const answer = {
      found: [
        { n: 2, kind: 'entrance', score: 0.8, sign: ' The Oaks ' },
        { n: 9, kind: 'pool', score: 1 },
        { n: 1, kind: 'kitchen', score: 1 },
      ],
    };
    const out = readSheet(answer, g.shots, g);
    expect(out.map((f) => [f.kind, f.sign, f.shot.order])).toEqual([['entrance', 'The Oaks', 1]]);
    expect(readSheet('no json', g.shots, g)).toEqual([]);
  });

  it('believes a pool only where listings name one', () => {
    const none = [gallery('a', [null], { features: '' })];
    expect(
      shortlist('The Oaks', [found('pool'), found('street')], none).map((f) => f.kind),
    ).toEqual(['street']);
    expect(shortlist('The Oaks', [found('pool')], [gallery('a', [null])])).toHaveLength(1);
  });

  it('does not take another place’s gate for this one’s', () => {
    const gate = (sign: string) => [found('entrance', 0.9, { sign })];
    const kind = (sign: string) => shortlist('Lake Wellbrook', gate(sign), [])[0]?.kind;
    expect(kind('WELLBROOK')).toBe('entrance');
    expect(kind('Bay Creek')).toBe('green');
  });

  it('shows the unusual first, two of a kind and five at most, and nothing bad, pinned, repeated or dull', () => {
    const ok = { bad: false, pin: false, same_as: null, appeal: 7 };
    const picked = [
      found('pool'),
      found('entrance'),
      found('street', 0.9),
      found('street', 0.8),
      found('street', 0.7),
      found('overview'),
      found('water'),
      found('green'),
    ];
    const photos = picked.map((_, i) => ({ n: i + 1, ...ok }));
    const all = ownPhotos(picked, readCheck({ photos }, picked.length));
    expect(all.map((f) => f.kind)).toEqual(['entrance', 'overview', 'water', 'green', 'street']);
    const marred = [
      { ...ok, n: 1, bad: true },
      { ...ok, n: 2, pin: true },
      { ...ok, n: 3, same_as: 1 },
      { ...ok, n: 4, appeal: 3 },
    ];
    // The fifth was not answered for.
    expect(ownPhotos(picked.slice(0, 5), readCheck({ photos: marred }, 5))).toEqual([]);
    const child = { photos: [{ ...ok, n: 1, people: true }] };
    expect(ownPhotos(picked.slice(0, 1), readCheck(child, 1))).toEqual([]);
  });
});

describe('landmarks', () => {
  const at = { lat: 34, lng: -84 };
  const mark = (name: string, north: number, over: Partial<Landmark> = {}): Landmark => ({
    name,
    type: 'park',
    lat: 34 + north / 69,
    lng: -84,
    ratings: 100,
    photoId: name,
    ...over,
  });

  it('gives as many as are asked for, near ones first, none when none are', () => {
    const three = [mark('far', 30), mark('near', 1), mark('next', 2)];
    expect(nearestLandmarks(at, three, 2).map((l) => l.name)).toEqual(['near', 'next']);
    expect(nearestLandmarks(at, three, 3)).toHaveLength(3);
    expect(nearestLandmarks(at, three, 3, 4)).toHaveLength(2);
    expect(nearestLandmarks(at, three, 0)).toEqual([]);
  });

  it('takes one place under two names once, the better known a little further off, a library last', () => {
    const same = [mark('park', 1), mark('the park pavilion', 1.2), mark('other', 3)];
    expect(nearestLandmarks(at, same, 2).map((l) => l.name)).toEqual(['park', 'other']);
    const known = [mark('small', 1, { ratings: 3 }), mark('famous', 1.8, { ratings: 9999 })];
    expect(nearestLandmarks(at, known, 1)[0]?.name).toBe('famous');
    const books = [mark('books', 1, { type: 'library' }), mark('green', 2)];
    expect(nearestLandmarks(at, books, 1)[0]?.name).toBe('green');
  });

  it('uses no Wikimedia photograph, no night, no sign and no small one', () => {
    const good = {
      source: 'google_places',
      ai_score: 0.9,
      ai_tags: {
        usable: true,
        primary_category: 'landscape',
        residential_scope: 'none',
        text: [],
        pins: [],
        view: { light: 'day' },
        description: 'A lake with a wooden pier.',
      },
      width_px: 1600,
      height_px: 1200,
    };
    const but = (tags: object) => ({ ...good, ai_tags: { ...good.ai_tags, ...tags } });
    expect(landmarkPhotoOk(good)).toBe(true);
    expect(landmarkPhotoOk({ ...good, source: 'wikimedia_commons' })).toBe(false);
    expect(landmarkPhotoOk({ ...good, height_px: 500 })).toBe(false);
    expect(landmarkPhotoOk(but({ view: { light: 'night' } }))).toBe(false);
    expect(landmarkPhotoOk(but({ description: 'A park sign by the road.' }))).toBe(false);
    expect(landmarkPhotoOk({ ...good, ai_tags: null })).toBe(false);
  });
});

describe('the cover of a card', () => {
  const of = (...photos: [string, number | null][]) =>
    coverFirst(photos.map(([kind, appeal]) => ({ kind, appeal, cover_at: null }))).map(
      (p) => p.kind,
    );

  it('is the most appealing of the unusual kinds, before a pool that scored higher', () => {
    expect(of(['entrance', 8], ['water', 9], ['pool', 10])).toEqual(['water', 'entrance', 'pool']);
    expect(of(['entrance', 8], ['overview', 8], ['pool', 9])[0]).toBe('entrance');
  });

  it('is a common kind where the unusual ones are dull', () => {
    expect(of(['overview', 6], ['courts', 6], ['green', 8])[0]).toBe('green');
  });

  it('is a landmark only where the community has none of its own, and then the first', () => {
    expect(of(['landmark', 10], ['street', 5])[0]).toBe('street');
    expect(
      coverFirst([
        { kind: 'landmark', appeal: null, cover_at: null, n: 1 },
        { kind: 'landmark', appeal: 9, cover_at: null, n: 2 },
      ])[0]?.n,
    ).toBe(1);
    expect(coverFirst([])).toEqual([]);
  });

  it('is the one a reviewer chose, the last where there are two, whatever it scored', () => {
    const photos = [
      { kind: 'water', appeal: 9, cover_at: null },
      { kind: 'pool', appeal: 4, cover_at: '2026-12-30T23:40:00+00:00' },
      { kind: 'landmark', appeal: null, cover_at: '2026-12-30T23:41:00.5+00:00' },
    ];
    expect(coverFirst(photos).map((p) => p.kind)).toEqual(['landmark', 'water', 'pool']);
  });
});
