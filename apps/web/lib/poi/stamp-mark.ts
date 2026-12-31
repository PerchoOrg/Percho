/**
 * A stock-photo mark stamped in a photo's corner (phase1052) — the mark of
 * CoStar's Homes.com, a competitor: a photo carrying it is never shown, the
 * owner's own approval included (phase1060).
 *
 * The 2026-12-14 board triage found a small logo in the lower-right corner of
 * 22 school aerials across 13 community boards (Kings Cove, Brookstone I,
 * Woodstock Knoll …) — the owner's rule: no words, logo or watermark laid over
 * the picture. They are commercial real-estate photos posted to Google Maps
 * under several contributor names (Saki Yamotoshi, Kenshima Hishito, Xaiver
 * Houston, an apartment building's own account), each carrying the same
 * pale six-blade mark about 45 px across at 1,240 px wide, 10 px in from the
 * corner. The Curator's `has_overlay_text` never fires on it (it is not text)
 * and `untext.py` does not see it, so it is looked for here, in the pixels.
 *
 * How: the corner's fine detail (the picture less its local mean) is matched
 * against the mark's average, made from 23 marked photos
 * (`stamp-mark-template.json`), at a few sizes and offsets. On 130 photos from
 * those contributors and 250 others: every other photo scored 0.24 or less,
 * the marked ones 0.29–0.9; the unmarked photos of the same contributors
 * scored under 0.2.
 *
 * On the 13,106 photos on show (2026-12-31): five carried it. One of them, a
 * school with a bright kerb behind the mark, scored 0.289 and had been passed
 * over, while chance took a balcony's railing to 0.286 (and the stickers on one
 * restaurant's door to 0.341). What parts them is WHERE: a chance match falls
 * anywhere, the mark sits in its own place, and there no unmarked photo scored
 * more than 0.255. A match there counts a little more (`AT_HOME`, phase1570).
 */
import sharp from 'sharp';
import template from './stamp-mark-template.json';

/** The corner examined, in px at `AT_WIDTH`. */
const REGION = 100;
const AT_WIDTH = 1240;
/** Widths the photo is matched at: the mark is not always the same share of the frame. */
const WIDTHS = [1100, 1170, 1240, 1310, 1380];
/** The local mean taken out before matching: (2·6+1)² px. */
const BLUR_R = 6;
export const STAMP_MIN_SCORE = 0.3;
/** Added to a match in the mark's own place: its own size, `HOME_PX` either way. */
const AT_HOME = 0.03;
const HOME_PX = 2;

const tz = template.values;
const tNorm = Math.sqrt(tz.reduce((s, v) => s + v * v, 0));

async function cornerDetail(bytes: Uint8Array, width: number): Promise<Float32Array | null> {
  const meta = await sharp(bytes).metadata();
  if (!meta.width || !meta.height) return null;
  const height = Math.round((meta.height * width) / meta.width);
  if (height < REGION) return null;
  const { data } = await sharp(bytes)
    .greyscale()
    .resize(width, height, { fit: 'fill' })
    .extract({ left: width - REGION, top: height - REGION, width: REGION, height: REGION })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = new Float32Array(REGION * REGION);
  for (let y = 0; y < REGION; y++) {
    for (let x = 0; x < REGION; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -BLUR_R; dy <= BLUR_R; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= REGION) continue;
        for (let dx = -BLUR_R; dx <= BLUR_R; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= REGION) continue;
          sum += data[yy * REGION + xx] ?? 0;
          n++;
        }
      }
      out[y * REGION + x] = (data[y * REGION + x] ?? 0) - sum / n;
    }
  }
  return out;
}

/** How closely the photo's lower-right corner matches the mark, -1..1, and `AT_HOME` more in its place. */
export async function stampScore(bytes: Uint8Array): Promise<number> {
  const { width: tw, height: th, left, top } = template;
  let best = -1;
  for (const width of WIDTHS) {
    const detail = await cornerDetail(bytes, width).catch(() => null);
    if (!detail) continue;
    for (let oy = -8; oy <= 4; oy++) {
      for (let ox = -8; ox <= 2; ox++) {
        const x0 = left + ox;
        const y0 = top + oy;
        if (x0 < 0 || y0 < 0 || x0 + tw > REGION || y0 + th > REGION) continue;
        let mean = 0;
        for (let y = 0; y < th; y++)
          for (let x = 0; x < tw; x++) mean += detail[(y0 + y) * REGION + x0 + x] ?? 0;
        mean /= tw * th;
        let dot = 0;
        let norm = 0;
        let i = 0;
        for (let y = 0; y < th; y++) {
          for (let x = 0; x < tw; x++) {
            const v = (detail[(y0 + y) * REGION + x0 + x] ?? 0) - mean;
            dot += v * (tz[i++] ?? 0);
            norm += v * v;
          }
        }
        const home = width === AT_WIDTH && Math.abs(ox) <= HOME_PX && Math.abs(oy) <= HOME_PX;
        const score = dot / (Math.sqrt(norm) * tNorm + 1e-9) + (home ? AT_HOME : 0);
        if (score > best) best = score;
      }
    }
  }
  return best;
}

export async function hasStampMark(bytes: Uint8Array): Promise<boolean> {
  return (await stampScore(bytes)) >= STAMP_MIN_SCORE;
}

/** The template's own geometry, for the tests. */
export const STAMP_TEMPLATE = { ...template, region: REGION, atWidth: AT_WIDTH };
