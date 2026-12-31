/** `pois.location`, `"(lng,lat)"` → `{ lat, lng }`. Returns null on anything unparseable. */
export function parsePoint(raw: unknown): { lat: number; lng: number } | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^\(?\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)?$/);
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}
