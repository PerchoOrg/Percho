/**
 * Where a typed place name is (phase448).
 *
 *   GET /api/mobile/agent/places/locate?q=<name> → 200 { at: { lat, lng, label } | null }
 *
 * The Where step's map jumps to it when an agent's photos say nothing about
 * where they were taken. The name is the agent's own — any spelling — and
 * Google is asked, within the metro Percho covers; matching it to one of
 * our communities is `places/area`'s job, with the pin and size added.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { locateText } from '@/lib/poi/google-places';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

/** Metro Atlanta, where every community so far is: roughly Cartersville to Griffin, Carrollton to Monroe. */
const METRO = { low: { lat: 33.25, lng: -85.1 }, high: { lat: 34.6, lng: -83.6 } };

export const GET = timed(
  '/api/mobile/agent/places/locate',
  'GET',
  async function GET(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 120);
    if (q.length < 2) return NextResponse.json({ at: null });
    try {
      return NextResponse.json({ at: await locateText(`${q}, Georgia`, METRO) });
    } catch (err) {
      console.error('[mobile/agent/places/locate]', (err as Error).message);
      return NextResponse.json({ at: null });
    }
  },
);
