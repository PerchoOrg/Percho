/**
 * Which community a home is in (phase977) — see `lib/lookup/server.ts`.
 *
 *   GET /api/mobile/lookup?q=<address or link>&from=agent|search&keep=0|1[&listings=0]
 *   → 200 LookupResult | 400 { error } | 429 { error } | 500 { error }
 *
 * Open to everyone: buyers look up an address in Search, agents a client's
 * link on the Agent tab. Each answer may cost one Google geocode, so an
 * address is held per instance (`lib/lookup/geocode.ts`) and a caller is
 * held to a soft per-minute limit. A signed-in caller's id goes with the
 * kept row; a bad token does not reject.
 */
import { mobileUser } from '@/lib/agent-films/server';
import { keepLookup, lookupHome } from '@/lib/lookup/server';
import { tooMany } from '@/lib/picks/limit';
import { timed } from '@/lib/site-health/timed';
import { parseMobileListingsFlag } from '@/lib/zod/mobile-listings';
import { mobileLookupQuerySchema } from '@/lib/zod/mobile-lookup';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const PER_MINUTE = 30;

export const GET = timed('/api/mobile/lookup', 'GET', async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = mobileLookupQuerySchema.safeParse({
    q: url.searchParams.get('q') ?? '',
    from: url.searchParams.get('from') ?? undefined,
    keep: url.searchParams.get('keep') ?? undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  if (tooMany(req, 'lookup', PER_MINUTE)) {
    return NextResponse.json({ error: 'too_many' }, { status: 429 });
  }

  try {
    const result = await lookupHome(parsed.data.q, { listings: parseMobileListingsFlag(url) });
    if (parsed.data.keep) {
      const user = await mobileUser(req);
      await keepLookup(result, parsed.data.from, user?.id ?? null);
    }
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    console.error(`[lookup] ${message}`);
    return NextResponse.json({ error: 'lookup_failed' }, { status: 500 });
  }
});
