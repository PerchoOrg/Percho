/**
 * A read of the database that gets no answer is asked a second time (phase1582).
 *
 * On 2026-12-31 from 02:24 UTC some requests from Vercel to Supabase were never
 * answered, though the database was idle and the rest came back in a tenth of a
 * second. A page makes dozens of reads and waits for all of them, so one lost
 * request cost the whole answer: half the feed's ended in a 504 at 20 s.
 *
 * The first request is left running and the first answer of the two is taken,
 * so a read that is truly slow comes back when it always did. Only reads: a
 * write that got no answer may have been made, and a second would make it twice.
 */
export const ASK_AGAIN_MS = 3000;

type Ask = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** The path of a table's read ("/rest/v1/cities"); null for anything else. */
function readPath(input: RequestInfo | URL, init?: RequestInit): string | null {
  if (typeof input !== 'string' && !(input instanceof URL)) return null;
  const method = init?.method?.toUpperCase() ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') return null;
  const { pathname } = new URL(input);
  return pathname.startsWith('/rest/v1/') ? pathname : null;
}

export function askAgain(ask: Ask): Ask {
  return async (input, init) => {
    const path = readPath(input, init);
    const first = ask(input, init);
    if (!path) return first;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ASK_AGAIN_MS);
    });
    const answer = await Promise.race([first, late]).finally(() => clearTimeout(timer));
    if (answer) return answer;

    // The path only: a filter can hold an email address.
    console.warn(`[supabase] no answer in ${ASK_AGAIN_MS} ms, asked again: ${path}`);
    // The header makes it another request to Next, which would otherwise hand
    // back the one already waiting (React's dedupe, the data cache's lock).
    const headers = new Headers(init?.headers);
    headers.set('x-ask', '2');
    return Promise.any([first, ask(input, { ...init, headers })]).catch(() => first);
  };
}
