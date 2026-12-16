/**
 * How long each request the phone makes takes (phase1053 — owner 2026-12-16,
 * on the health check: 「不止是health api 我要看实际请求的latency」).
 *
 * Every `/api/mobile` handler is wrapped in `timed`: when it has answered, one
 * row — route, method, status, milliseconds — goes to `request_timings`, after
 * the response is on its way (`waitUntil`), so the write costs the caller
 * nothing. Production only. The time is the handler's, on the server: the trip
 * to the phone is not in it.
 */
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { waitUntil } from '@vercel/functions';

/** On a request the health check makes itself, so it is not counted as a person's. */
export const PROBE_HEADER = 'x-percho-probe';

async function record(route: string, method: string, status: number, ms: number): Promise<void> {
  try {
    const { error } = await createUncachedServiceClient()
      .from('request_timings')
      .insert({ route, method, status, ms });
    if (error) console.warn('[timing] write failed', error.message);
  } catch (err) {
    console.warn('[timing] write failed', err instanceof Error ? err.message : err);
  }
}

/** Names the route on its answer, for the phone's own timing of it (phase1054). */
export const ROUTE_HEADER = 'x-percho-route';

function named(response: Response, route: string): Response {
  try {
    response.headers.set(ROUTE_HEADER, route);
  } catch {
    // A response whose headers cannot be changed goes out as it is.
  }
  return response;
}

export function timed<A extends unknown[]>(
  /** The route as its folder names it: `/api/mobile/community/[id]`. */
  route: string,
  method: string,
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args) => {
    const request = args[0];
    if (
      process.env.VERCEL_ENV !== 'production' ||
      (request instanceof Request && request.headers.has(PROBE_HEADER))
    ) {
      return named(await handler(...args), route);
    }
    const started = Date.now();
    let status = 500;
    try {
      const response = await handler(...args);
      status = response.status;
      return named(response, route);
    } finally {
      waitUntil(record(route, method, status, Date.now() - started));
    }
  };
}
