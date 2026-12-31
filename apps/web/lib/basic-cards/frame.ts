/**
 * The plain bands round a listing's photograph (phase1589): an older gallery
 * pads a picture out to 4:3 in white or black, and a card it fills shows the
 * bands. Bands on two facing sides are a frame; on one side they are sky, or
 * a wall. PURE — `basic-card-photos.ts` reads the pixels and cuts.
 */

/** The picture is read at this many pixels a side, in grey. */
export const FRAME_READ = 200;
/** Thinner than this on either of two facing sides is no frame. */
const AT_LEAST = 0.02;
/** What a line of pixels all lighter, or all darker, than this is made of. */
const WHITE = 247;
const BLACK = 8;

/** The share of the width and of the height to cut from each side; null where there is no frame. */
export function frameOf(grey: Uint8Array): { x: number; y: number } | null {
  const n = FRAME_READ;
  const plain = (line: number, row: boolean) => {
    let lo = 255;
    let hi = 0;
    for (let i = 0; i < n; i++) {
      const v = grey[row ? line * n + i : i * n + line] ?? 0;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return lo >= WHITE || hi <= BLACK;
  };
  const band = (row: boolean) => {
    const run = (fromEnd: boolean) => {
      let k = 0;
      while (k < n * 0.45 && plain(fromEnd ? n - 1 - k : k, row)) k++;
      return k;
    };
    const both = Math.max(run(false), run(true));
    // The two bands are one frame's: cut at the wider, and a line more for its soft edge.
    return Math.min(run(false), run(true)) / n >= AT_LEAST ? (both + 1) / n : 0;
  };
  const cut = { x: band(false), y: band(true) };
  return cut.x > 0 || cut.y > 0 ? cut : null;
}
