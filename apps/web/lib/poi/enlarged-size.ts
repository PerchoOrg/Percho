/**
 * How large a photograph is when a film shows it.
 *
 * A film's photographs are chosen first and enlarged after (phase1550), so the
 * plan judges one that has not been enlarged yet by the size it will have. It
 * can: the worker doubles what is small and leaves what is large. Held against
 * the 76,582 photographs enlarged by 2026-12-30, the size foreseen and the size
 * made say the same of "too small for the screen" for all but two of those no
 * words were cut from; and the ones with words on them are enlarged before a
 * film is planned (`enlargeFirst`).
 */

/** `scripts/render-worker/enhance.py`: a photograph under this on its long edge is doubled. */
export const SR_SKIP_EDGE = 2400;
/** And none is left larger than this. */
export const MAX_EDGE = 3200;

export interface SizedPhoto {
  width_px?: number | null;
  height_px?: number | null;
  enhanced_status?: string | null;
  enhanced_meta?: { width?: number; height?: number } | null;
}

/** What the worker makes of a photograph this large. PURE. */
export function enlargedSize(width: number, height: number): { width: number; height: number } {
  const long = Math.max(width, height);
  const factor = long < SR_SKIP_EDGE ? 2 : 1;
  const scale = long * factor > MAX_EDGE ? MAX_EDGE / long : factor;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * The size of the file the render will read: the enlarged one's where it is
 * made, what it will be where it is not, and as taken where enlarging it failed
 * or a person turned the enlarged file down. PURE.
 */
export function playedSize(p: SizedPhoto): { width: number; height: number } {
  const width = p.width_px ?? 0;
  const height = p.height_px ?? 0;
  if (p.enhanced_status === 'approved' || p.enhanced_status === 'ready') {
    return { width: p.enhanced_meta?.width ?? width, height: p.enhanced_meta?.height ?? height };
  }
  if (p.enhanced_status === 'failed' || p.enhanced_status === 'rejected') return { width, height };
  return enlargedSize(width, height);
}
