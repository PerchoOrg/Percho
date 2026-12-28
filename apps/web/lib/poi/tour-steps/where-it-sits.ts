const MILE_M = 1609.34;

/** Miles by road from the centre to each point, in their order (OpenStreetMap's car router, free). */
export async function roadMiles(
  centre: { lat: number; lng: number },
  points: readonly { lat: number; lng: number }[],
): Promise<Array<number | null>> {
  const path = [centre, ...points].map((p) => `${p.lng},${p.lat}`).join(';');
  const ask = () =>
    fetch(
      `https://routing.openstreetmap.de/routed-car/table/v1/driving/${path}?sources=0&annotations=distance`,
      { headers: { 'user-agent': 'percho/1.0' }, signal: AbortSignal.timeout(30_000) },
    );
  try {
    // The free router turns a second caller away for a moment (429), or drops
    // the call: up to three more times, each a little later.
    let res: Response | null = null;
    for (let tries = 0; tries < 4; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, 3000 * tries));
      res = await ask().catch(() => null);
      if (res && res.status !== 429) break;
    }
    if (!res?.ok) throw new Error(`the router answered ${res?.status ?? 'nothing'}`);
    const table = (await res.json()) as { distances?: Array<Array<number | null>> };
    return points.map((_, i) => {
      const metres = table.distances?.[0]?.[i + 1];
      return typeof metres === 'number' ? Math.max(1, Math.round(metres / MILE_M)) : null;
    });
  } catch (err) {
    // `whereFacts` says them in a straight line instead.
    console.warn('[where-it-sits] no miles by road', { error: (err as Error).message });
    return points.map(() => null);
  }
}
