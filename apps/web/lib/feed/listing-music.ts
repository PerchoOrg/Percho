/**
 * A home card's music (phase537): the track its tour was cut to.
 *
 * The phone's home card shows the listing's photos now, not its film, and
 * plays the film's music under them (owner, 2026-12-02: 「给点背景音乐」).
 * The tour already chose that track from the home's price and year built
 * (`chooseListingBgm`), so the card reuses the choice instead of making one.
 *
 * Pure apart from reading the Supabase URL for the public link.
 */
import { bgmPublicUrl } from '@/lib/bgm/storage';

export interface MusicRow {
  listing_id: string;
  bgm: unknown;
}

/**
 * Listing id → public mp3 URL. Rows come newest first; a listing's first row
 * with a usable `bgm.path` ("vibe/file.mp3") wins.
 */
export function listingMusic(rows: readonly MusicRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of rows) {
    if (out.has(row.listing_id)) continue;
    const path = (row.bgm as { path?: unknown } | null)?.path;
    if (typeof path !== 'string') continue;
    const slash = path.indexOf('/');
    if (slash <= 0 || slash === path.length - 1) continue;
    out.set(row.listing_id, bgmPublicUrl(path.slice(0, slash), path.slice(slash + 1)));
  }
  return out;
}
