/**
 * Driving minutes and miles between points, from OpenStreetMap's roads by OSRM:
 * free, no traffic. For the Mac's scripts, never for the app.
 *
 * The Mac runs its own (phase1682, `scripts/osrm/`), so a figure can be made
 * for every place there is and kept. Where it is not running the public demo
 * server answers in its stead: the same roads, for light use, a request or two
 * a place.
 *
 * Asked again when it does not answer (phase1498). On 2026-12-30 nothing got
 * through to it for some two minutes while eight films were being cut; every
 * script asked once, and three films stopped before their cut for want of one
 * figure on the page ("no highway minutes").
 */
const OWN = 'http://127.0.0.1:5055/table/v1/driving/';
const PUBLIC = 'https://router.project-osrm.org/table/v1/driving/';
const AGENT = 'drive-times/1.0';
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

/** The Mac's own answer; null where it is not running, or has no road near a point. */
async function ownTable(query: string): Promise<DriveTable | null> {
  try {
    const res = await fetch(`${OWN}${query}`, {
      signal: AbortSignal.timeout(30_000),
    });
    return res.ok ? ((await res.json()) as DriveTable) : null;
  } catch {
    return null;
  }
}

/** One table request: `query` is the points and what is asked of them, as OSRM writes it. */
export async function driveTable(query: string, wait = pause): Promise<DriveTable> {
  const own = await ownTable(query);
  if (own) return own;
  let last = '';
  for (let tried = 0; tried <= WAITS.length; tried++) {
    if (tried > 0) await wait(WAITS[tried - 1] ?? 0);
    try {
      const res = await fetch(`${PUBLIC}${query}`, {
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

const METRES_A_MILE = 1609.344;

export interface DriveTo {
  minutes: number;
  miles: number;
}

/** The drive from `from` to each of `places`, whole minutes and miles; null where no road joins them. */
export async function drivesTo(
  from: { lat: number; lng: number },
  places: ReadonlyArray<{ lat: number; lng: number }>,
): Promise<Array<DriveTo | null>> {
  if (places.length === 0) return [];
  const points = [from, ...places].map((p) => `${p.lng},${p.lat}`).join(';');
  const body = await driveTable(`${points}?sources=0&annotations=duration,distance`);
  return places.map((_, i) => {
    // Column 0 is where the drive starts.
    const seconds = body.durations?.[0]?.[i + 1];
    const metres = body.distances?.[0]?.[i + 1];
    if (!seconds || !metres) return null;
    return {
      minutes: Math.round(seconds / 60),
      miles: Math.round(metres / METRES_A_MILE),
    };
  });
}
