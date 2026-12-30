/**
 * Driving minutes and miles between points from OSRM's public demo server:
 * free, keyless, OpenStreetMap's own map, no traffic. It is for light use —
 * the Mac's scripts, a request or two a place — and never for the app.
 *
 * Asked again when it does not answer (phase1498). On 2026-12-30 nothing got
 * through to it for some two minutes while eight films were being cut; every
 * script asked once, and three films stopped before their cut for want of one
 * figure on the page ("no highway minutes").
 */
const TABLE = 'https://router.project-osrm.org/table/v1/driving/';
const AGENT = 'percho-admin/1.0 (hello@percho.co)';
/** Seconds between one try and the next: under two minutes in all. */
const WAITS = [5, 15, 30, 60];

export interface DriveTable {
  /** Seconds, a row for each source; null where no road joins the two. */
  durations?: Array<Array<number | null>>;
  /** Metres, laid out the same. */
  distances?: Array<Array<number | null>>;
}

const pause = (seconds: number) => new Promise<void>((r) => setTimeout(r, seconds * 1000));

/** What kept a request from getting through, in a few words. */
const why = (err: unknown): string => {
  const { message, cause } = err as Error & { cause?: { code?: string } };
  return cause?.code ? `${message} (${cause.code})` : message;
};

/** One table request: `query` is the points and what is asked of them, as OSRM writes it. */
export async function driveTable(query: string, wait = pause): Promise<DriveTable> {
  let last = '';
  for (let tried = 0; tried <= WAITS.length; tried++) {
    if (tried > 0) await wait(WAITS[tried - 1] ?? 0);
    try {
      const res = await fetch(`${TABLE}${query}`, {
        headers: { 'User-Agent': AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return (await res.json()) as DriveTable;
      last = String(res.status);
      // Its answer to a request it cannot read is the same the second time.
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      last = why(err);
    }
  }
  throw new Error(`OSRM ${last}`);
}
