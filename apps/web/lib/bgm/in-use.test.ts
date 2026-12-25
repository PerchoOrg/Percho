import { describe, expect, it } from 'vitest';
import { type FilmMusic, placeKey, shippedTrack, tracksInUse, tracksOf } from './in-use';

const row = (
  entity: string,
  path: string,
  at: string,
  over: Partial<FilmMusic> = {},
): FilmMusic => ({
  entity,
  film: entity,
  place: 'cumming|ga',
  at,
  paths: [path],
  shipped: true,
  ...over,
});

describe('tracksOf', () => {
  it('names both tracks of a film that changes music', () => {
    expect(tracksOf({ path: 'a/1.mp3', next: { path: 'a/2.mp3', at_s: 78 } })).toEqual([
      'a/1.mp3',
      'a/2.mp3',
    ]);
    expect(tracksOf(null)).toEqual([]);
  });
});

describe('tracksInUse', () => {
  const self = { entity: 'community me', place: 'cumming|ga' };

  it('counts a plan nobody has rendered yet', () => {
    // 66 of 131 waiting films had the same two tracks: the plans of one batch
    // could not see each other.
    const { usage } = tracksInUse(
      [row('community a', 'x', '2026-12-24T09:00:00Z', { shipped: false })],
      self,
    );
    expect(usage).toEqual({ x: 1 });
  });

  it('counts a film once, by its newest row', () => {
    const { usage } = tracksInUse(
      [
        row('community a', 'old', '2026-12-20T00:00:00Z'),
        row('community a', 'old', '2026-12-21T00:00:00Z'),
        row('community a', 'new', '2026-12-24T00:00:00Z', { shipped: false }),
      ],
      self,
    );
    expect(usage).toEqual({ new: 1 });
  });

  it('keeps the films of the same city apart from the rest, and leaves its own out', () => {
    const { usage, near } = tracksInUse(
      [
        row('community a', 'x', '2026-12-20T00:00:00Z'),
        row('community b', 'x', '2026-12-20T00:00:00Z', {
          place: 'atlanta|ga',
        }),
        row('city c', 'y', '2026-12-20T00:00:00Z', { paths: ['y', 'z'] }),
        row('community me', 'mine', '2026-12-20T00:00:00Z'),
      ],
      self,
    );
    expect(usage).toEqual({ x: 2, y: 1, z: 1 });
    expect(near).toEqual({ x: 1, y: 1, z: 1 });
  });
});

describe('shippedTrack', () => {
  it('is the track of the last cut that went out, not of a plan', () => {
    const rows = [
      row('community a', 'first', '2026-12-01T00:00:00Z'),
      row('community a', 'second', '2026-12-10T00:00:00Z'),
      row('community a', 'planned', '2026-12-24T00:00:00Z', { shipped: false }),
    ];
    expect(shippedTrack(rows, 'community a')).toBe('second');
    expect(shippedTrack(rows, 'community b')).toBeNull();
  });
});

describe('placeKey', () => {
  it('is the city within its state, however it is cased', () => {
    expect(placeKey('Cumming', 'GA')).toBe(placeKey('CUMMING', 'ga'));
    expect(placeKey(null, 'GA')).toBeNull();
  });
});
