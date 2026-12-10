/**
 * A frame of a place's film, for the admin's Community and City lists.
 * (Their 30-day watch counts went in phase871.)
 */

/** A frame of a Stream film, small; null when the host is not configured. */
export function filmThumb(uid: string | null | undefined): string | null {
  const host = process.env.NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN?.trim();
  if (!uid || !host) return null;
  const full = host.endsWith('.cloudflarestream.com') ? host : `${host}.cloudflarestream.com`;
  return `https://${full}/${uid}/thumbnails/thumbnail.jpg?height=120`;
}
