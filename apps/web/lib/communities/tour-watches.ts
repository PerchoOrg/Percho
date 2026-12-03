/**
 * How often each place's film was watched in the app lately, for the admin's
 * Community and City lists (phase610). A watch is a `film_watch` event; its
 * `filmId` is the community's id, or `city/<slug>` / `area-city:<slug>` for a
 * city film.
 */

import type { createServiceClient } from '@/lib/supabase/server';

const DAYS = 30;

export async function loadFilmWatches(
  sb: ReturnType<typeof createServiceClient>,
  now = Date.now(),
): Promise<Map<string, number>> {
  const since = new Date(now - DAYS * 86_400_000).toISOString();
  const out = new Map<string, number>();
  // PostgREST answers at most 1000 rows; read to the end.
  for (let from = 0; from < 100_000; from += 1000) {
    const { data, error } = await sb
      .from('mobile_events')
      .select('payload')
      .eq('type', 'film_watch')
      .gte('at', since)
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`film watches read failed: ${error.message}`);
    for (const r of data ?? []) {
      const p = r.payload;
      const id = p && typeof p === 'object' && !Array.isArray(p) ? p.filmId : null;
      if (typeof id === 'string') out.set(id, (out.get(id) ?? 0) + 1);
    }
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** A frame of a Stream film, small; null when the host is not configured. */
export function filmThumb(uid: string | null | undefined): string | null {
  const host = process.env.NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN?.trim();
  if (!uid || !host) return null;
  const full = host.endsWith('.cloudflarestream.com') ? host : `${host}.cloudflarestream.com`;
  return `https://${full}/${uid}/thumbnails/thumbnail.jpg?height=120`;
}
