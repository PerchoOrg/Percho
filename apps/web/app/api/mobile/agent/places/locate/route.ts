/**
 * Where a typed place name is (phase448).
 *
 *   GET /api/mobile/agent/places/locate?q=<name>&city=<City, ST>&near=<lat,lng>
 *     → 200 { at: { lat, lng, label, city? } | null }
 *
 * The Where step's map jumps to it when an agent's photos say nothing about
 * where they were taken. The name is the agent's own — any spelling — and
 * Google is asked — around the city they typed (`city`), or around where
 * their photos were taken (`near`), anywhere in the country (phase1614; owner,
 * 2026-12-31: a Spotlight is not to be held to one place). `city: true` marks
 * an answer that is the city's own point: the name is not in it, or not typed
 * yet. Matching a name to one of our communities is `places/area`'s job, with
 * the pin and size added.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { METRO_ATLANTA } from '@/lib/geo/state-at';
import { locateText } from '@/lib/poi/google-places';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

/** Every state and DC, Hawaii to Maine: a city is looked for in all of them. */
const COUNTRY = { low: { lat: 18.9, lng: -179.2 }, high: { lat: 71.5, lng: -66.9 } };
/** How far from the city, or from where the photos were taken, its neighborhoods are: about 40 km. */
const REACH_DEG = 0.36;

type At = { lat: number; lng: number };

const around = ({ lat, lng }: At) => {
  const wide = REACH_DEG / Math.cos((lat * Math.PI) / 180);
  return {
    low: { lat: lat - REACH_DEG, lng: lng - wide },
    high: { lat: lat + REACH_DEG, lng: lng + wide },
  };
};

const Near = z
  .string()
  .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
  .transform((v) => {
    const [lat, lng] = v.split(',').map(Number);
    return { lat: lat ?? 0, lng: lng ?? 0 };
  })
  .pipe(z.object({ lat: z.number().min(-89).max(89), lng: z.number().min(-180).max(180) }));

async function locate(q: string, city: string, near: At | null) {
  if (near) return q.length < 2 ? null : locateText(q, around(near));
  // A build before phase1614 says neither: Percho's first films were all here.
  if (city.length < 3) return q.length < 2 ? null : locateText(`${q}, Georgia`, METRO_ATLANTA);
  const town = await locateText(city, COUNTRY);
  if (!town) return null;
  const place = q.length < 2 ? null : await locateText(`${q}, ${city}`, around(town));
  return place ?? { ...town, city: true };
}

export const GET = timed(
  '/api/mobile/agent/places/locate',
  'GET',
  async function GET(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const asked = new URL(req.url).searchParams;
    const words = (name: string) => (asked.get(name) ?? '').trim().slice(0, 120);
    const near = Near.safeParse(asked.get('near'));
    try {
      return NextResponse.json({
        at: await locate(words('q'), words('city'), near.success ? near.data : null),
      });
    } catch (err) {
      console.error('[mobile/agent/places/locate]', (err as Error).message);
      return NextResponse.json({ at: null });
    }
  },
);
