/**
 * A per-key limit held in the instance's memory: at most `perMinute` calls a
 * minute from one key (an install id, a sender). Good for stopping a loop or a
 * crude flood on a public route; it is not shared between instances and
 * forgets everything on a cold start.
 *
 * Each call makes its own limiter, so two routes never count against each
 * other:
 *
 *   const rateLimited = rateLimiter(12);
 *   if (rateLimited(installId)) return tooManyRequests();
 */
export function rateLimiter(perMinute: number): (key: string, now?: number) => boolean {
  const recent = new Map<string, number[]>();
  return (key, now = Date.now()) => {
    const stamps = (recent.get(key) ?? []).filter((t) => t > now - 60_000);
    if (stamps.length >= perMinute) {
      recent.set(key, stamps);
      return true;
    }
    stamps.push(now);
    recent.set(key, stamps);
    // Unbounded growth guard: this map lives for the instance's lifetime.
    if (recent.size > 10_000) recent.clear();
    return false;
  };
}
