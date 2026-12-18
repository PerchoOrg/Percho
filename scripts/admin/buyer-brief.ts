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
 * Prints counts and spans by community — no listing row is printed or kept.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web buyer:brief ../../scripts/admin/data/buyer-briefs/b1.json
 *     reads only: the communities, most fitting homes for sale first.
 *   … b1.json --page --agent <agent-slug> --client "<name>" --communities <slug,slug,…> [--apply]
 *     the buyer's page: a Community Picks list of the agent's, a DRAFT, holding
 *     the brief and what the feed says of each chosen community today. The
 *     client's name is given here and kept on the list alone — never in the
 *     brief file. A community without a film is kept on the list and joins
 *     the page the day its film is on show. Dry run without --apply.
 *   … --page --code <code> --communities <…> --apply
 *     the same list again: its communities and the feed's figures refreshed,
 *     its title, note and answers left alone.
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
import { homeFitsBrief } from '../../apps/web/lib/buyer-briefs/page.js';
import { type PerchoCommunity, perchoMatcher } from '../../apps/web/lib/fmls-stats/build.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { pickCode } from '../../apps/web/lib/picks/rules.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { buyerBriefSchema, pickBriefSchema } from '../../apps/web/lib/zod/buyer-brief.js';
import { pickFiltersSchema } from '../../apps/web/lib/zod/community-picks.js';
import { PICKS_MAX, letterNote, letterTitle } from '../../packages/shared/src/picks.js';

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
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const PAGE = process.argv.includes('--page');
const APPLY = process.argv.includes('--apply');
const HOST = 'https://www.percho.co';
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient({ timeoutMs: 60_000 });

const money = (v: number) =>
  v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : `$${Math.round(v / 1000)}K`;

/** Flat-earth is exact enough at 34°N over a few kilometres. */
const km = (aLat: number, aLng: number, bLat: number, bLng: number) =>
  Math.hypot((aLat - bLat) * 111, (aLng - bLng) * 92);
/** Percho's row further than this from the feed's homes of that name is likely another place. */
const SAME_PLACE_KM = 1.5;

function line(c: BriefCommunity, film: string, name: string, notes: string): string {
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
    notes,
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
  const matches = named.map((c) =>
    match({ key: c.key, lat: c.lat, lng: c.lng, out: { county: c.county } }),
  );
  const held = matches.map((all) => all.find((p) => filmed.has(p.id)) ?? all[0] ?? null);
  const ids = held.flatMap((p) => (p ? [p.id] : []));
  // What Percho's own profile says of each: the card's highway figure, and the
  // schools it is zoned to — the listing's school is typed by its agent, so a
  // community whose profile names another school is marked for a person to check.
  const highway = new Map<string, string>();
  const zone = new Map<string, string>();
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await sb
      .from('communities')
      .select('id, highway:profile->highway, links:profile->links')
      .in('id', ids.slice(i, i + ID_BATCH));
    if (error) throw new Error(`profile read failed: ${error.message}`);
    for (const row of data ?? []) {
      const h = row.highway as { display?: string; label?: string } | null;
      if (h?.display && h.label) highway.set(row.id, `${h.display} ${h.label}`);
      const links = (row.links ?? []) as { label?: string; group?: string }[];
      const schools = links
        .filter((l) => l.group === 'Schools' && / (HS|MS)$/.test(l.label ?? ''))
        .map((l) => l.label ?? '');
      if (schools.length > 0) zone.set(row.id, schools.join(', '));
    }
  }
  const notesOf = (c: BriefCommunity, p: PerchoCommunity): string => {
    const schools = zone.get(p.id);
    const wanted = [...brief.high.map((n) => `${n} HS`), ...brief.middle.map((n) => `${n} MS`)];
    const kinds = [
      ...(brief.high.length > 0 ? ['HS'] : []),
      ...(brief.middle.length > 0 ? ['MS'] : []),
    ];
    const off =
      schools !== undefined &&
      kinds.some(
        (kind) =>
          !wanted.some((w) => w.endsWith(kind) && schools.toLowerCase().includes(w.toLowerCase())),
      );
    const away =
      c.lat !== null && c.lng !== null && p.lat !== null && p.lng !== null
        ? km(c.lat, c.lng, p.lat, p.lng)
        : null;
    return [
      highway.get(p.id) ?? '',
      schools ? `${off ? 'ZONE? ' : ''}${schools}` : '',
      away !== null && away > SAME_PLACE_KM ? `ROW ${away.toFixed(1)} km AWAY` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };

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
    console.log(line(c, film, p?.name.trim() ?? c.name, p ? notesOf(c, p) : ''));
  });
  const loose = found.find((c) => !c.key);
  if (loose) {
    console.log(
      `Naming no subdivision: ${loose.active} for sale (${loose.activeNew} new), ${loose.sold} sold.`,
    );
  }
  if (!PAGE) return;

  // ── The buyer's page ───────────────────────────────────────────────────────
  const slugs = (arg('--communities') ?? '').split(',').filter(Boolean);
  const code = arg('--code');
  const client = arg('--client');
  const agentSlug = arg('--agent');
  if (slugs.length === 0 || slugs.length > PICKS_MAX || (!code && (!client || !agentSlug))) {
    throw new Error(
      `--page needs --communities (1–${PICKS_MAX} slugs) and either --code, or --agent and --client`,
    );
  }
  const chosen = slugs.map((slug) => {
    const c = communities.find((x) => x.slug === slug);
    if (!c) throw new Error(`no community with the slug ${slug}`);
    return c;
  });
  const facts = Object.fromEntries(
    chosen.map((c) => {
      const groups = named.filter((_, i) => matches[i]?.some((p) => p.id === c.id));
      const years = groups.flatMap((g) => (g.built ? [g.built.from, g.built.to] : []));
      return [
        c.id,
        {
          sold: groups.reduce((n, g) => n + g.sold, 0),
          soldNew: groups.reduce((n, g) => n + g.soldNew, 0),
          built: years.length > 0 ? { from: Math.min(...years), to: Math.max(...years) } : null,
        },
      ];
    }),
  );
  const stored = pickBriefSchema.parse({
    price: brief.price,
    bedsMin: brief.bedsMin,
    high: brief.high,
    middle: brief.middle,
    ...(brief.builtSince !== undefined ? { builtSince: brief.builtSince } : {}),
    facts,
    readOn: now.toISOString().slice(0, 10),
  });
  const pageIds = chosen.map((c) => c.id);
  // The homes that fit there today are on the page when it is first seen; a
  // home listed later is the new one.
  const homes = await sb
    .from('listings')
    .select(
      'id, price, beds, high:home_details->schools->>high, middle:home_details->schools->>middle',
    )
    .in('community_id', pageIds)
    .eq('status', 'active');
  if (homes.error) throw new Error(`listings: ${homes.error.message}`);
  const fitting = (homes.data ?? [])
    .filter((h) =>
      homeFitsBrief(
        { price: h.price, beds: h.beds, high: h.high ?? null, middle: h.middle ?? null },
        stored,
      ),
    )
    .map((h) => h.id as string);

  console.log(`\nThe page: ${chosen.length} communities, ${fitting.length} homes that fit today.`);
  for (const c of chosen) {
    const f = facts[c.id];
    console.log(
      `  ${filmed.has(c.id) ? 'FILM   ' : 'no film'} ${c.name.trim()} — sold ${f?.sold ?? 0}, ` +
        `built ${f?.built ? `${f.built.from}–${f.built.to}` : '—'}`,
    );
  }
  if (!APPLY) {
    console.log('dry run — pass --apply to write the list.');
    return;
  }
  if (code) {
    const { data, error } = await sb
      .from('community_picks')
      .update({
        community_ids: pageIds,
        brief: stored,
        updated_at: now.toISOString(),
      })
      .eq('code', code)
      .not('brief', 'is', null)
      .select('code');
    if (error || !data?.length) throw new Error(`no buyer's page with the code ${code}`);
    console.log(`refreshed: ${HOST}/p/${code}?preview=1`);
    return;
  }
  const agent = await sb.from('agents').select('id, name').eq('slug', agentSlug).maybeSingle();
  if (agent.error || !agent.data) throw new Error(`no agent with the slug ${agentSlug}`);
  const fresh = pickCode();
  const { error } = await sb.from('community_picks').insert({
    code: fresh,
    agent_id: agent.data.id,
    client_name: client,
    title: letterTitle(client ?? '', pageIds.length),
    note: letterNote(client ?? '', agent.data.name),
    filters: pickFiltersSchema.parse({}),
    kind: 'all',
    community_ids: pageIds,
    city_ids: [],
    // The agent's until they share it: the notifier tells nobody of a draft.
    draft: true,
    watch_new: true,
    homes_sent: fitting,
    brief: stored,
  });
  if (error) throw new Error(`community_picks insert: ${error.message}`);
  console.log(`made (a draft of ${agent.data.name}'s): ${HOST}/p/${fresh}?preview=1`);
}

main().catch((err) => {
  console.error('[buyer-brief]', err instanceof Error ? err.message : err);
  process.exit(1);
});
