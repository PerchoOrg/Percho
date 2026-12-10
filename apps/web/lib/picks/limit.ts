/**
 * A per-address limit on the client's routes (`/api/picks/<code>/*`,
 * phase888), which anyone holding a link may call. Held in the instance's
 * memory, as the site's enquiry form does; the address itself is hashed.
 */
import { createHash } from 'node:crypto';

const recent = new Map<string, number[]>();

export function tooMany(req: Request, route: string, perMinute: number): boolean {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const key = createHash('sha256').update(`${route}:${ip}`).digest('hex');
  const now = Date.now();
  const stamps = (recent.get(key) ?? []).filter((t) => t > now - 60_000);
  const over = stamps.length >= perMinute;
  if (!over) stamps.push(now);
  recent.set(key, stamps);
  if (recent.size > 10_000) recent.clear();
  return over;
}
