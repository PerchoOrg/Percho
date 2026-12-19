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
 *   … b1.json --no-drives
 *     the same without measuring drives to the brief's anchor (they are paid).
 *   … b1.json --page --agent <agent-slug> --client "<name>" --communities <slug,slug,…> [--apply]
 *     the buyer's page: a Community Picks list of the agent's, a DRAFT, holding
 *     the brief and what the feed says of each chosen community today. The
 *     client's name is given here and kept on the list alone — never in the
 *     brief file. A community without a film is kept on the list and joins
 *     the page the day its film is on show. Dry run without --apply.
 *   … --page … --cities <city-slug,…>
 *     cities whose own films lead the page, and whose limits its map draws.
 *   … --page … --blocks <file.json>
 *     blocks of facts above the communities, written for this buyer (see
 *     `briefBlockSchema`): what a city's communities number, what the budget
 *     buys against another metro. A refresh without the flag clears them.
 *   … --page --code <code> --communities <…> --apply
 *     the same list again: its communities and the feed's figures refreshed,
 *     its title, note and answers left alone.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  BRIEF_SELECT,
  type BriefCommunity,
  type BriefRow,
  SCHOOL_SELECT,
  type SchoolRow,
  briefFilter,
  namesFilter,
  schoolShare,
  tallyBrief,
} from '../../apps/web/lib/buyer-briefs/match.js';
import { homeFitsBrief } from '../../apps/web/lib/buyer-briefs/page.js';
import { type DriveTimes, driveTimes } from '../../apps/web/lib/cities/drive-times.js';
import {
  type PerchoCommunity,
  normalizeSubdivision,
  perchoMatcher,
} from '../../apps/web/lib/fmls-stats/build.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { pickCode } from '../../apps/web/lib/picks/rules.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import {
  briefBlockSchema,
  buyerBriefSchema,
  pickBriefSchema,
} from '../../apps/web/lib/zod/buyer-brief.js';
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
/** Skip the paid drive measurements: a second look at a brief already measured. */
const NO_DRIVES = process.argv.includes('--no-drives');
const HOST = 'https://www.percho.co';
const sb = createClient(url, key, { auth: { persistSession: false } });
const here = dirname(fileURLToPath(import.meta.url));
const bridge = new BridgeClient({ timeoutMs: 60_000 });

const money = (v: number) =>
  v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : `$${Math.round(v / 1000)}K`;

/** Flat-earth is exact enough at 34°N over a few kilometres. */
const km = (aLat: number, aLng: number, bLat: number, bLng: number) =>
  Math.hypot((aLat - bLat) * 111, (aLng - bLng) * 92);
/** Percho's row further than this from the feed's homes of that name is likely another place. */
const SAME_PLACE_KM = 1.5;
/** Fewer of a community's listings than this naming the brief's school: marked for a person to check. */
const SCHOOL_SHARE = 0.8;
/** The school count reads two years of every listing there. */
const SCHOOL_MONTHS = 24;
/** Subdivision names asked for in one request; the filter is a URL. */
const NAMES_PER_READ = 12;
/** Drives measured for one brief, most fitting homes first: two paid requests each. */
const DRIVES_MAX = 45;
/** A community further than this in a straight line is not within any drive the briefs ask for. */
const KM_A_MINUTE = 0.9;
const ZONE = 'America/New_York';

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
  const schoolSince = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - SCHOOL_MONTHS, 1))
    .toISOString()
    .slice(0, 10);

  const communities = await readAllPages<PerchoCommunity & { slug: string }>((from, to) =>
    sb.from('communities').select('id, slug, name, county, lat, lng').order('id').range(from, to),
  );
  const match = perchoMatcher(communities);
  const slugOf = new Map(communities.map((c) => [c.id, c.slug]));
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
  // The feed's other names for a community, kept by hand ("Promenade at Sawnee
  // Village" is Sawnee Village's): the name rules alone would call it unknown.
  const otherNames = JSON.parse(
    readFileSync(join(here, 'data/community-fmls-names.json'), 'utf8'),
  ) as { communities: Record<string, string[]> };
  const byOtherName = new Map(
    communities.flatMap((c) =>
      (otherNames.communities[c.slug] ?? []).map(
        (name) => [`${normalizeSubdivision(name)}|${(c.county ?? '').trim()}`, c] as const,
      ),
    ),
  );
  const matches = named.map((c) => {
    const known = byOtherName.get(`${c.key}|${c.county}`);
    return [
      ...(known ? [known] : []),
      ...match({ key: c.key, lat: c.lat, lng: c.lng, out: { county: c.county } }),
    ];
  });
  const held = matches.map((all) => all.find((p) => filmed.has(p.id)) ?? all[0] ?? null);
  const ids = held.flatMap((p) => (p ? [p.id] : []));
  // The card's highway figure, from Percho's own profile.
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
  // Every listing of the communities found, whatever its price: how many of
  // them name the brief's school (see `schoolShare` — one agent's slip must
  // not put a community on a page).
  const asksSchool = brief.high.length + brief.middle.length > 0;
  const everyListing: SchoolRow[] = [];
  // By the normalised name where the feed's spelling holds it ("Wild Timber Ph 02"
  // would find one phase alone); else as the feed spells it ("St. Ives").
  const spelled = named
    .map((c) => (c.name.toLowerCase().includes(c.key) ? c.key : c.name))
    .filter(Boolean);
  for (let i = 0; asksSchool && i < spelled.length; i += NAMES_PER_READ) {
    const names = spelled.slice(i, i + NAMES_PER_READ);
    everyListing.push(
      ...(await bridge.selectProperties<SchoolRow>(
        { raw: namesFilter(names, 'Active') },
        SCHOOL_SELECT,
      )),
      ...(await bridge.selectProperties<SchoolRow>(
        { raw: namesFilter(names, 'Closed', schoolSince) },
        SCHOOL_SELECT,
      )),
    );
  }
  const share = schoolShare(everyListing, brief);
  // The drive to the place the buyer wants to stay near, from the middle of
  // each community's fitting homes — only for those that could be in reach.
  const anchor = brief.anchor;
  const wants = (c: BriefCommunity) =>
    (brief.oneLevel ? c.activeOneLevel * 2 + c.soldOneLevel : 0) +
    (brief.noHoa ? c.activeNoHoa * 2 + c.soldNoHoa : 0);
  const drives = new Map<string, DriveTimes>();
  // For a page, the drives that matter are its own communities': those first, whatever their count.
  const pageSlugs = PAGE ? (arg('--communities') ?? '').split(',').filter(Boolean) : [];
  const onPage = (c: BriefCommunity) =>
    matches[named.indexOf(c)]?.some((p) => pageSlugs.includes(slugOf.get(p.id) ?? '')) ?? false;
  if (anchor && !NO_DRIVES) {
    const near = named
      .filter(
        (c) =>
          (pageSlugs.length === 0 || onPage(c)) &&
          c.lat !== null &&
          c.lng !== null &&
          km(c.lat, c.lng, anchor.lat, anchor.lng) <= anchor.minutes * KM_A_MINUTE,
      )
      // Where the brief has preferences, the communities that answer them are measured first.
      .sort((a, b) => wants(b) - wants(a) || b.active - a.active || b.sold - a.sold)
      .slice(0, DRIVES_MAX);
    for (const c of near) {
      drives.set(
        `${c.key}|${c.county}`,
        await driveTimes({ lat: c.lat ?? 0, lng: c.lng ?? 0 }, anchor, ZONE, now),
      );
    }
  }
  const notesOf = (c: BriefCommunity, p: PerchoCommunity | null): string => {
    const s = share.get(`${c.key}|${c.county}`);
    const away =
      p && c.lat !== null && c.lng !== null && p.lat !== null && p.lng !== null
        ? km(c.lat, c.lng, p.lat, p.lng)
        : null;
    const d = drives.get(`${c.key}|${c.county}`);
    return [
      anchor
        ? d
          ? `${d.min > anchor.minutes ? 'FAR ' : ''}${d.min} min to ${anchor.name} (${d.max} at rush)`
          : 'out of reach'
        : '',
      brief.oneLevel ? `one level ${c.activeOneLevel} for sale, ${c.soldOneLevel} sold` : '',
      brief.noHoa ? `no association ${c.activeNoHoa} for sale, ${c.soldNoHoa} sold` : '',
      p ? (highway.get(p.id) ?? '') : '',
      s ? `${s.named / s.of < SCHOOL_SHARE ? 'SCHOOL? ' : ''}school on ${s.named} of ${s.of}` : '',
      away !== null && away > SAME_PLACE_KM ? `ROW ${away.toFixed(1)} km AWAY` : '',
      // What `--communities` takes, and where the feed's homes of that name are.
      p ? `slug ${slugOf.get(p.id) ?? '?'}` : '',
      c.lat !== null && c.lng !== null ? `@${c.lat.toFixed(4)},${c.lng.toFixed(4)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };

  // Counted after the fit: the feed's filter only narrows the read.
  const total = (pick: (c: BriefCommunity) => number) => found.reduce((n, c) => n + pick(c), 0);
  console.log(
    `${brief.label}: ${total((c) => c.active)} homes for sale fit, ${total((c) => c.sold)} sold since ${since}; ` +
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
    console.log(line(c, film, p?.name.trim() ?? c.name, notesOf(c, p)));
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
  // Cities whose own films lead the page (`--cities alpharetta,johns-creek`): a
  // buyer still choosing a city sees the city first.
  const cityIds = (arg('--cities') ?? '')
    .split(',')
    .filter(Boolean)
    .map((slug) => `city:${slug}-ga`);
  if (slugs.length + cityIds.length > PICKS_MAX) {
    throw new Error(`a page holds at most ${PICKS_MAX} places, cities and communities together`);
  }
  if (cityIds.length > 0) {
    const known = await sb.from('city_geo_units').select('id').in('id', cityIds);
    if (known.error || (known.data ?? []).length !== cityIds.length) {
      throw new Error(`not every city of --cities is known: ${cityIds.join(', ')}`);
    }
  }
  // Blocks of facts written for this buyer (`--blocks <file.json>`, an array).
  const blocksFile = arg('--blocks');
  const blocks = blocksFile
    ? briefBlockSchema.array().parse(JSON.parse(readFileSync(blocksFile, 'utf8')))
    : [];
  const chosen = slugs.map((slug) => {
    const c = communities.find((x) => x.slug === slug);
    if (!c) throw new Error(`no community with the slug ${slug}`);
    return c;
  });
  const facts = Object.fromEntries(
    chosen.map((c) => {
      const groups = named.filter((_, i) => matches[i]?.some((p) => p.id === c.id));
      const years = groups.flatMap((g) => (g.built ? [g.built.from, g.built.to] : []));
      const drive = groups.flatMap((g) => drives.get(`${g.key}|${g.county}`) ?? [])[0];
      return [
        c.id,
        {
          sold: groups.reduce((n, g) => n + g.sold, 0),
          soldNew: groups.reduce((n, g) => n + g.soldNew, 0),
          built: years.length > 0 ? { from: Math.min(...years), to: Math.max(...years) } : null,
          ...(drive ? { drive: { min: drive.min, max: drive.max } } : {}),
          ...(brief.oneLevel
            ? { oneLevel: groups.reduce((n, g) => n + g.activeOneLevel + g.soldOneLevel, 0) }
            : {}),
          ...(brief.noHoa
            ? { noHoa: groups.reduce((n, g) => n + g.activeNoHoa + g.soldNoHoa, 0) }
            : {}),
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
    builtRequired: brief.builtRequired,
    lang: brief.lang,
    oneLevel: brief.oneLevel,
    noHoa: brief.noHoa,
    ...(brief.anchor ? { anchor: brief.anchor } : {}),
    facts,
    blocks,
    readOn: now.toISOString().slice(0, 10),
  });
  const pageIds = chosen.map((c) => c.id);
  // The homes that fit there today are on the page when it is first seen; a
  // home listed later is the new one.
  const homes = await sb
    .from('listings')
    .select(
      'id, community_id, price, beds, year_built, high:home_details->schools->>high, middle:home_details->schools->>middle, condition:home_details->features->condition',
    )
    .in('community_id', pageIds)
    .eq('status', 'active');
  if (homes.error) throw new Error(`listings: ${homes.error.message}`);
  const fitting = (homes.data ?? [])
    .filter((h) =>
      homeFitsBrief(
        {
          price: h.price,
          beds: h.beds,
          high: h.high ?? null,
          middle: h.middle ?? null,
          built: h.year_built ?? null,
          condition: Array.isArray(h.condition) ? (h.condition as string[]) : [],
        },
        stored,
      ),
    )
    .map((h) => h.id as string);

  console.log(`\nThe page: ${chosen.length} communities, ${fitting.length} homes that fit today.`);
  for (const c of chosen) {
    const f = facts[c.id];
    const counts = named
      .filter((_, i) => matches[i]?.some((p) => p.id === c.id))
      .flatMap((g) => share.get(`${g.key}|${g.county}`) ?? []);
    const namedBy = counts.reduce((n, x) => n + x.named, 0);
    const of = counts.reduce((n, x) => n + x.of, 0);
    const school =
      of > 0
        ? `, school on ${namedBy} of ${of}${namedBy / of < SCHOOL_SHARE ? ' — SCHOOL?' : ''}`
        : '';
    const built = f?.built ? `${f.built.from}–${f.built.to}` : '—';
    console.log(
      `  ${filmed.has(c.id) ? 'FILM   ' : 'no film'} ${c.name.trim()} — sold ${f?.sold ?? 0}, built ${built}${school}`,
    );
  }
  if (!APPLY) {
    console.log('dry run — pass --apply to write the list.');
    return;
  }
  if (code) {
    const before = await sb
      .from('community_picks')
      .select('client_name, title, community_ids, homes_sent, draft')
      .eq('code', code)
      .not('brief', 'is', null)
      .maybeSingle();
    if (before.error || !before.data) throw new Error(`no buyer's page with the code ${code}`);
    const { client_name: name, title, community_ids: old, homes_sent: sent, draft } = before.data;
    // A community added now comes with the homes that fit there today, as one
    // added in the app does: only a home listed after this is new. A draft has
    // not been seen at all, so every home that fits today is there when it is.
    const added = new Set(pageIds.filter((id) => !old.includes(id)));
    const there = draft
      ? fitting
      : (homes.data ?? [])
          .filter((h) => added.has(h.community_id) && fitting.includes(h.id))
          .map((h) => h.id as string);
    const { error } = await sb
      .from('community_picks')
      .update({
        community_ids: pageIds,
        city_ids: cityIds,
        brief: stored,
        homes_sent: [...new Set([...(sent as string[]), ...there])],
        // The drafted title counts the communities; one the agent wrote is theirs.
        ...(title === letterTitle(name, old.length)
          ? { title: letterTitle(name, pageIds.length) }
          : {}),
        updated_at: now.toISOString(),
      })
      .eq('code', code);
    if (error) throw new Error(`community_picks update: ${error.message}`);
    console.log(`refreshed: ${HOST}/p/${code}?preview=1`);
    return;
  }
  const agent = await sb.from('agents').select('id, name').eq('slug', agentSlug).maybeSingle();
  if (agent.error || !agent.data) throw new Error(`no agent with the slug ${agentSlug}`);
  // The letter is the agent's to rewrite; on a Chinese page its draft is Chinese.
  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name.trim();
  const letter =
    brief.lang === 'zh'
      ? {
          // The name as given: a Chinese name has no first word to greet by.
          title: `${(client ?? '').trim()}，为你挑的 ${pageIds.length} 个小区`,
          note: [
            `${(client ?? '').trim()} 你好，`,
            '',
            '这几个小区是我按你说的条件一个个挑的。有空先看看视频，喜欢的点“喜欢”，拿不准的点“再看看”，看完发给我，我来安排看房。',
            '',
            `— ${first(agent.data.name)}`,
          ].join('\n'),
        }
      : {
          title: letterTitle(client ?? '', pageIds.length),
          note: letterNote(client ?? '', agent.data.name),
        };
  const fresh = pickCode();
  const { error } = await sb.from('community_picks').insert({
    code: fresh,
    agent_id: agent.data.id,
    client_name: client,
    title: letter.title,
    note: letter.note,
    filters: pickFiltersSchema.parse({}),
    kind: 'all',
    community_ids: pageIds,
    city_ids: cityIds,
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
