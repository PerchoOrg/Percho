import { describe, expect, it } from 'vitest';
import { FRAME_READ, frameOf } from './frame';

const N = FRAME_READ;
/** A grey picture with plain bands of `v`, so many lines deep on each side. */
const picture = (b: { top?: number; bottom?: number; left?: number; right?: number }, v = 255) =>
  Uint8Array.from({ length: N * N }, (_, i) => {
    const y = Math.floor(i / N);
    const x = i % N;
    const plain =
      y < (b.top ?? 0) || y >= N - (b.bottom ?? 0) || x < (b.left ?? 0) || x >= N - (b.right ?? 0);
    return plain ? v : 60 + ((x * 7 + y * 13) % 120);
  });

describe('frameOf', () => {
  it('finds white and black bands on facing sides', () => {
    expect(frameOf(picture({ top: 20, bottom: 20 }))).toEqual({ x: 0, y: 21 / N });
    expect(frameOf(picture({ left: 25, right: 24 }, 0))).toEqual({ x: 26 / N, y: 0 });
    expect(frameOf(picture({ top: 12, bottom: 12, left: 30, right: 30 }))).toEqual({
      x: 31 / N,
      y: 13 / N,
    });
  });
  it('leaves a picture alone: no bands, a white sky, a hairline', () => {
    expect(frameOf(picture({}))).toBeNull();
    expect(frameOf(picture({ top: 60 }))).toBeNull();
    expect(frameOf(picture({ top: 2, bottom: 2 }))).toBeNull();
  });
});
