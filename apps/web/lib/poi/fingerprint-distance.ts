/**
 * Comparing two picture fingerprints (`poi_photos.dhash`, phase859). PURE.
 * Shared by a city's photo pool and a community film's plan, which find
 * copies of one picture the same way (phase860).
 */

/** Bits two fingerprints may differ by and still be one picture (phase857: copies 0–7, the closest different photos 12). */
export const SAME_PICTURE_BITS = 8;

/** How far apart two fingerprints are, in bits. PURE. */
export function fingerprintDistance(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}
