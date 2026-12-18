/**
 * Which communities answer one buyer's brief — the first step of a buyer's
 * own page (phase1063).
 *
 * Why: an agent's client asks for things the Search finder cannot be set to —
 * a named high school, four bedrooms, new or redone. This asks the FMLS feed
 * for the homes that fit, for sale now and sold in the last twelve months,
 * counts them by community, and says of each whether Percho holds it and has
 * a film of it. The agent and the owner choose the page's communities from
 * the printout; the ones without a film are filmed before the page is sent.
 * What fits and how it is counted is `apps/web/lib/buyer-briefs/match.ts`
 * (tested); this file is the I/O.
 *
 * Reads only. Prints counts and spans by community — no listing row is
 * printed or kept.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web buyer:brief ../../scripts/admin/data/buyer-briefs/b1.json
 */

import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  BRIEF_SELECT,
  type BriefCommunity,
  type BriefRow,
  briefFilter,
  tallyBrief,
} from '../../apps/web/lib/buyer-briefs/match.js';
import { type PerchoCommunity, perchoMatcher } from '../../apps/web/lib/fmls-stats/build.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { buyerBriefSchema } from '../../apps/web/lib/zod/buyer-brief.js';

/** The live feed has ~28,000 Active residential rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
const SOLD_MONTHS = 12;
/** `.in()` of a few hundred uuids fails silently; stay well under. */
const ID_BATCH = 100;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('usage: buyer:brief <brief.json>');
  process.exit(1);
}
const brief = buyerBriefSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient({ timeoutMs: 60_000 });

const money = (v: number) =>
  v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : `$${Math.round(v / 1000)}K`;

function line(c: BriefCommunity, film: string, name: string, highway: string): string {
  const asking = c.asking ? ` ${money(c.asking.from)}–${money(c.asking.to)}` : '';
  const sale =
    c.active === 0
      ? 'none for sale'
      : `${c.active} for sale (${c.activeNew} new, ${c.activeRedone} redone)${asking}`;
  const built = c.built ? `built ${c.built.from}–${c.built.to}` : '';
  return [
    film.padEnd(14),
    `${name} — ${c.city}, ${c.county}`.padEnd(52),
    sale.padEnd(46),
    `sold ${c.sold} (${c.soldNew} new)`.padEnd(18),
    built.padEnd(16),
    highway,
  ].join(' ');
}

async function main() {
  const probe = await bridge.listProperties(
    { raw: "StandardStatus eq 'Active' and PropertyType eq 'Residential'" },
    1,
    0,
  );
  if ((probe['@odata.count'] ?? 0) < MIN_LIVE_ACTIVE) {
    console.error('[buyer-brief] the feed is not the live dataset. Nothing read.');
    process.exit(1);
  }
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - SOLD_MONTHS, 1))
    .toISOString()
    .slice(0, 10);
  const active = await bridge.selectProperties<BriefRow>(
    { raw: briefFilter(brief, 'Active') },
    BRIEF_SELECT,
  );
  const closed = await bridge.selectProperties<BriefRow>(
    { raw: briefFilter(brief, 'Closed', since) },
    BRIEF_SELECT,
  );
  const found = tallyBrief({ brief, active, closed });

  const communities = await readAllPages<PerchoCommunity & { slug: string }>((from, to) =>
    sb.from('communities').select('id, slug, name, county, lat, lng').order('id').range(from, to),
  );
  const match = perchoMatcher(communities);
  const films = await readAllPages<{ community_id: string | null }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .is('agent_film_id', null)
      .order('id')
      .range(from, to),
  );
  const filmed = new Set(films.map((f) => f.community_id));
  const boards = await readAllPages<{ community_id: string | null; state: string }>((from, to) =>
    sb
      .from('film_boards')
      .select('community_id, state')
      .not('community_id', 'is', null)
      .order('updated_at')
      .range(from, to),
  );
  // Oldest first, so a community's latest board is the one kept.
  const board = new Map(boards.map((b) => [b.community_id, b.state]));

  const named = found.filter((c) => c.key);
  const held = named.map((c) => {
    const all = match({ key: c.key, lat: c.lat, lng: c.lng, out: { county: c.county } });
    return all.find((p) => filmed.has(p.id)) ?? all[0] ?? null;
  });
  const ids = held.flatMap((p) => (p ? [p.id] : []));
  const highway = new Map<string, string>();
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await sb
      .from('communities')
      .select('id, highway:profile->highway')
      .in('id', ids.slice(i, i + ID_BATCH));
    if (error) throw new Error(`profile read failed: ${error.message}`);
    for (const row of data ?? []) {
      const h = row.highway as { display?: string; label?: string } | null;
      if (h?.display && h.label) highway.set(row.id, `${h.display} ${h.label}`);
    }
  }

  console.log(
    `${brief.label}: ${active.length} homes for sale fit, ${closed.length} sold since ${since}; ` +
      `${named.length} communities.`,
  );
  named.forEach((c, i) => {
    const p = held[i] ?? null;
    const film = !p
      ? 'not in Percho'
      : filmed.has(p.id)
        ? 'FILM'
        : board.has(p.id)
          ? `board: ${board.get(p.id)}`
          : 'no film';
    console.log(line(c, film, p?.name.trim() ?? c.name, p ? (highway.get(p.id) ?? '') : ''));
  });
  const loose = found.find((c) => !c.key);
  if (loose) {
    console.log(
      `Naming no subdivision: ${loose.active} for sale (${loose.activeNew} new), ${loose.sold} sold.`,
    );
  }
}

main().catch((err) => {
  console.error('[buyer-brief]', err instanceof Error ? err.message : err);
  process.exit(1);
});
