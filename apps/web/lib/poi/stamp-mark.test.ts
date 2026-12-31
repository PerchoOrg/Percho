import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { STAMP_MIN_SCORE, STAMP_TEMPLATE, hasStampMark, stampScore } from './stamp-mark';

/** A 1240×827 grey photo: a soft gradient with grain, the mark added at `strength`. */
async function photo(strength: number, seed = 1): Promise<Uint8Array> {
  const w = STAMP_TEMPLATE.atWidth;
  const h = 827;
  const px = new Uint8Array(w * h);
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) px[y * w + x] = 90 + (x / w) * 60 + (y / h) * 30 + rand() * 24;
  const { width: tw, height: th, left, top, values, region } = STAMP_TEMPLATE;
  const x0 = w - region + left;
  const y0 = h - region + top;
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const at = (y0 + y) * w + x0 + x;
      px[at] = Math.max(
        0,
        Math.min(255, (px[at] ?? 0) + ((values[y * tw + x] ?? 0) / 10) * strength),
      );
    }
  const jpeg = await sharp(Buffer.from(px), { raw: { width: w, height: h, channels: 1 } })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Uint8Array(jpeg);
}

describe('stamp mark (phase1052)', () => {
  it('finds the mark in the corner', async () => {
    expect(await hasStampMark(await photo(1))).toBe(true);
  });

  // A.L. Burruss Elementary, 2026-12-31: a bright kerb behind the mark took it to 0.289.
  it('finds a faint one, for sitting where the mark sits (phase1570)', async () => {
    const score = await stampScore(await photo(0.135));
    expect(score).toBeGreaterThan(STAMP_MIN_SCORE);
    // Its likeness alone would have passed it over.
    expect(score).toBeLessThan(STAMP_MIN_SCORE + 0.03);
  });

  it('passes a photo without it', async () => {
    const score = await stampScore(await photo(0, 7));
    expect(score).toBeLessThan(STAMP_MIN_SCORE);
    expect(await hasStampMark(await photo(0, 3))).toBe(false);
  });

  it('passes a file it cannot read', async () => {
    expect(await hasStampMark(new Uint8Array([1, 2, 3]))).toBe(false);
  });
});
