/**
 * Roughly where a phone is, by its network (phase1637): the feed deals the
 * cities near it first. Vercel reads it off the request's address; the phone
 * is not asked for its location, and nothing here is stored or logged.
 *
 * It goes back as a header set in `middleware.ts`, not in the answer: the
 * answer is one for everyone and is kept by the CDN.
 *
 * PURE.
 */

/** Read by the app (`hooks/use-feed-pool.ts`): "33.8,-84.4". */
export const NEAR_HEADER = 'x-percho-near';

/** To a tenth of a degree, about seven miles: the city, never the street. */
export function nearOf(headers: Headers): string | undefined {
  const at = ['x-vercel-ip-latitude', 'x-vercel-ip-longitude'].map((name) =>
    Number.parseFloat(headers.get(name) ?? ''),
  );
  return at.every(Number.isFinite) ? at.map((n) => n.toFixed(1)).join(',') : undefined;
}
