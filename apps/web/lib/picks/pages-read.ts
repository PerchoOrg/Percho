/**
 * Every page an agent sent a client, with what the client did on it
 * (phase1266) — the reads behind `/admin/people/pages`. Service key; the
 * caller checks `requireAdmin` first (CLAUDE.md §3 rule 7).
 */
import { readAllPages } from '@/lib/supabase/paginate';
import type { TypedClient } from '@/lib/supabase/server';
import { isDemo } from '@/lib/usage/people-read';
import { USAGE_TIME_ZONE } from '@/lib/usage/summary';
import { type Readout, type ReadoutReaction, readout } from './readout';

const DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
});
/** Ids per `.in()` read: a filter of a few hundred uuids is a URL the API refuses. */
const IN_CHUNK = 100;

export interface ClientPage {
  id: string;
  code: string;
  client: string;
  /** `demo`: Percho's own account for App Review and our walks. */
  agent: { slug: string; name: string; demo: boolean };
  draft: boolean;
  closed: boolean;
  /** Made by hand for one buyer, from what they asked for. */
  brief: boolean;
  sentAt: string;
  /** Opened at all: by an act on record, or before those were kept (2026-12-18). */
  opened: boolean;
  /** When the server first saw it opened; the agent's own tap on the link counts. */
  openedAt: string | null;
  communityIds: string[];
  /** Each place's city, by the place's id; a city's film has its own name. */
  cityOf: ReadonlyMap<string, string | null>;
  read: Readout;
}

async function named(
  ids: readonly string[],
  read: (part: string[]) => PromiseLike<{
    data: { id: string | null; name: string; city?: string | null }[] | null;
    error: { message: string } | null;
  }>,
) {
  const out: { id: string | null; name: string; city?: string | null }[] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK) {
    const { data, error } = await read(ids.slice(i, i + IN_CHUNK));
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
  }
  return out;
}

export async function readClientPages(sb: TypedClient): Promise<ClientPage[]> {
  const [picks, agents, ofCommunities, ofCities, events] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('community_picks')
        .select(
          'id, code, agent_id, client_name, draft, brief, community_ids, city_ids, sent_at, opened_at, closed_at',
        )
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb.from('agents').select('id, slug, name, email').order('id').range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('community_pick_reactions')
        .select('pick_id, community_id, verdict, pass_reason, note, watched_at, opened_homes')
        .order('pick_id')
        .order('community_id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('community_pick_city_reactions')
        .select('pick_id, city_id, verdict, pass_reason, note, watched_at')
        .order('pick_id')
        .order('city_id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('community_pick_events')
        .select('pick_id, at, kind, place_id, detail')
        .order('id')
        .range(from, to),
    ),
  ]);
  const [communities, cities] = await Promise.all([
    named([...new Set(picks.flatMap((p) => p.community_ids))], (part) =>
      sb.from('communities').select('id, name, city').in('id', part),
    ),
    named([...new Set(picks.flatMap((p) => p.city_ids))], (part) =>
      // A list names a city by its geo unit, "city:suwanee-ga", not by its row.
      sb
        .from('cities')
        .select('id:geo_unit_id, name')
        .in('geo_unit_id', part),
    ),
  ]);
  const placeOf = new Map([
    ...communities.map((c) => [c.id, { name: c.name, city: c.city ?? null }] as const),
    ...cities.map((c) => [c.id, { name: c.name, city: c.name }] as const),
  ]);
  const agentOf = new Map(agents.map((a) => [a.id, a]));

  return picks.map((p) => {
    const ids = [...p.community_ids, ...p.city_ids];
    const reactions: ReadoutReaction[] = [
      ...ofCommunities
        .filter((r) => r.pick_id === p.id)
        .map((r) => ({ ...r, placeId: r.community_id, openedHomes: r.opened_homes })),
      ...ofCities
        .filter((r) => r.pick_id === p.id)
        .map((r) => ({ ...r, placeId: r.city_id, openedHomes: [] })),
    ].map((r) => ({
      placeId: r.placeId,
      verdict: r.verdict,
      passReason: r.pass_reason,
      note: r.note,
      watchedAt: r.watched_at,
      openedHomes: r.openedHomes,
    }));
    const read = readout({
      places: ids.flatMap((id) => {
        const place = placeOf.get(id);
        return place ? [{ id, name: place.name }] : [];
      }),
      reactions,
      events: events
        .filter((e) => e.pick_id === p.id)
        .map((e) => ({
          at: e.at,
          kind: e.kind,
          placeId: e.place_id,
          detail:
            e.detail && typeof e.detail === 'object' && !Array.isArray(e.detail)
              ? (e.detail as Record<string, unknown>)
              : null,
        })),
      dayOf: (iso) => DAY.format(new Date(iso)),
    });
    const agent = agentOf.get(p.agent_id);
    return {
      id: p.id,
      code: p.code,
      client: p.client_name,
      agent: {
        slug: agent?.slug ?? '',
        name: agent?.name ?? 'An agent',
        demo: isDemo(agent?.email ?? null),
      },
      draft: p.draft,
      closed: p.closed_at !== null,
      brief: p.brief !== null,
      sentAt: p.sent_at,
      opened: read.opens > 0 || p.opened_at !== null,
      openedAt: read.firstOpen ?? p.opened_at,
      communityIds: p.community_ids,
      cityOf: new Map(ids.map((id) => [id, placeOf.get(id)?.city ?? null])),
      read,
    };
  });
}

// ─── all of them together ──────────────────────────────────────────────────

/** What a client can do with a page, each counted on its own. */
export const PAGE_STEPS = [
  { key: 'sent', words: 'Sent to the client' },
  { key: 'opened', words: 'Opened' },
  { key: 'played', words: 'Played a tour' },
  { key: 'homes', words: 'Looked at homes' },
  { key: 'answered', words: 'Answered on a place' },
  { key: 'back', words: 'Came back another day' },
] as const;
export type PageStep = (typeof PAGE_STEPS)[number]['key'];

export function did(page: Pick<ClientPage, 'draft' | 'opened' | 'read'>, step: PageStep): boolean {
  const { read } = page;
  if (page.draft) return false;
  switch (step) {
    case 'sent':
      return true;
    case 'opened':
      return page.opened;
    case 'played':
      return read.played > 0;
    case 'homes':
      return read.places.some((p) => p.homesSeen || p.homes > 0);
    case 'answered':
      return read.liked + read.maybe + read.passed + read.notes > 0;
    case 'back':
      return read.cameBack;
  }
}

export interface PlaceAcross {
  id: string;
  name: string;
  city: string | null;
  pages: number;
  played: number;
  homes: number;
  liked: number;
  passed: number;
}

/** The places on these pages by what clients did with them; one nobody touched is left out. */
export function placesAcross(pages: readonly ClientPage[]): PlaceAcross[] {
  const by = new Map<string, PlaceAcross>();
  for (const page of pages) {
    for (const p of page.read.places) {
      const row = by.get(p.id) ?? {
        id: p.id,
        name: p.name,
        city: page.cityOf.get(p.id) ?? null,
        pages: 0,
        played: 0,
        homes: 0,
        liked: 0,
        passed: 0,
      };
      row.pages += 1;
      row.played += p.played ? 1 : 0;
      row.homes += p.homes;
      row.liked += p.answer === 'like' ? 1 : 0;
      row.passed += p.answer === 'pass' ? 1 : 0;
      by.set(p.id, row);
    }
  }
  return [...by.values()]
    .filter((r) => r.played + r.homes + r.liked + r.passed > 0)
    .sort(
      (a, b) =>
        b.liked - a.liked ||
        b.homes - a.homes ||
        b.played - a.played ||
        a.name.localeCompare(b.name),
    );
}
