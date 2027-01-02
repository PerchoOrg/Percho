/**
 * The places people asked for, read for /admin/people/requests (phase1684):
 * which still have no film on show, who asked, and where each film stands.
 *
 * Service role, from an admin page that has checked who is asking. Kept for
 * the request: the tab's count (the layout) and the page read it once.
 */
import { type BasicLevel, readStills } from '@/lib/basic-cards/stills';
import { fetchCommunityListCards } from '@/lib/communities/list';
import type { NamedPlace } from '@/lib/listings/place-match';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { readAllPages, readByIds } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { cache } from 'react';
import { type AskedPlace, askedPlaces } from './asked-places';
import { readAccounts, teamOf } from './people-read';
import { answerFromFilms, answerFromPlace } from './search-answers';

export interface AskedTile {
  key: string;
  name: string;
  detail: string;
  /** Where the place opens; none for words that name no place. */
  href: string | null;
  photo: string | null;
  /** The team's are marked: they are asked for somebody. */
  askers: { key: string; name: string; href: string; team: boolean }[];
  lastAt: string;
  stands: { words: string; href?: string };
}

export interface Asked {
  waiting: AskedTile[];
  /** Asked for, and with a film on show now. */
  onShow: string[];
}

/** Where the film of a place stands, by its open board. */
function filmStands(board: { id: string; state: string } | undefined): AskedTile['stands'] {
  if (!board) return { words: 'No film yet' };
  if (board.state === 'review')
    return { words: 'Review the storyboard', href: `/review/${board.id}` };
  if (board.state === 'watch') return { words: 'Watch the film', href: `/review/${board.id}` };
  return { words: 'Film being made' };
}

export const readAsked = cache(async (): Promise<Asked> => {
  const sb = createUncachedServiceClient();
  const [requests, filmed, cities, areas, cityCuts, areaCuts, boards, accounts] = await Promise.all(
    [
      readAllPages((from, to) =>
        sb
          .from('community_requests')
          .select(
            'q, place_kind, place_name, community_id, install_id, user_id, lat, lng, pin_near, created_at',
          )
          .order('id')
          .range(from, to),
      ),
      fetchCommunityListCards(),
      readAllPages((from, to) =>
        sb.from('cities').select('id, slug, name, state').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('metro_areas').select('id, slug, name, state').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('city_tour_assemblies')
          .select('place:city_id, created_at')
          .eq('status', 'ready')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('metro_area_tour_assemblies')
          .select('place:metro_area_id, created_at')
          .eq('status', 'ready')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('film_boards')
          .select('id, state, community_id, city_id, metro_area_id')
          .neq('state', 'closed')
          .order('id')
          .range(from, to),
      ),
      readAccounts(sb),
    ],
  );
  const team = await teamOf(sb, accounts);

  const onShow = new Set([
    ...filmed.map((c) => c.id),
    ...[...cityCuts, ...areaCuts].filter((a) => !isOffAir(a.created_at)).map((a) => a.place),
  ]);
  const filmedPlaces: NamedPlace[] = [
    ...[...areas, ...cities].filter((p) => onShow.has(p.id)).map((p) => ({ ...p, city: null })),
    ...filmed,
  ];
  const asked = askedPlaces(requests, {
    communities: await readByIds(
      [...new Set(requests.flatMap((r) => r.community_id ?? []))],
      (ids, from, to) =>
        sb
          .from('communities')
          .select('id, slug, name, city, state')
          .in('id', ids)
          .order('id')
          .range(from, to),
    ),
    cities,
    areas,
  });
  /** The film that answers a request: the place's own, or for words the one they name or nearly do. */
  const answeredBy = (a: AskedPlace): string | null => {
    if (a.place) return onShow.has(a.place.id) ? a.name : null;
    const found =
      answerFromFilms(a.q, filmedPlaces) ?? answerFromPlace(a.q, null, 0, filmedPlaces, () => null);
    return found.kind === 'found' || found.kind === 'near' ? found.name : null;
  };
  const waiting = asked.filter((a) => answeredBy(a) === null);

  const stillsOf = (level: BasicLevel) =>
    readStills(
      sb,
      level,
      waiting.flatMap((a) => (a.place?.level === level ? [a.place.id] : [])),
    );
  // A tile without its photograph still says what was asked for.
  const stills = await Promise.all([
    stillsOf('community'),
    stillsOf('city'),
    stillsOf('area'),
  ]).catch((err) => {
    console.warn('[requests] photographs unavailable', err instanceof Error ? err.message : err);
    return [];
  });

  const askerOf = ({ userId, installId }: AskedPlace['askers'][number]) => {
    const agent = accounts.agents.find((a) => a.user_id === userId);
    const buyer = accounts.buyers.find((b) => b.user_id === userId);
    return {
      key: userId ?? installId,
      name: agent?.name ?? (userId ? buyer?.display_name || 'A buyer' : 'Someone not signed in'),
      href: agent
        ? `/admin/people/agent/${agent.slug}`
        : `/admin/people/buyer/${userId ?? installId}`,
      team: (userId !== null && team.users.has(userId)) || team.phones.has(installId),
    };
  };
  return {
    waiting: waiting.map((a) => {
      const id = a.place?.id;
      return {
        key: a.key,
        name: a.name,
        detail: a.detail,
        href: a.place?.href ?? null,
        photo: id ? (stills.map((m) => m.get(id)?.[0]?.thumbUrl).find((url) => url) ?? null) : null,
        askers: a.askers.map(askerOf),
        lastAt: a.lastAt,
        stands: filmStands(
          boards.find(
            (b) => id && (b.community_id === id || b.city_id === id || b.metro_area_id === id),
          ),
        ),
      };
    }),
    onShow: [...new Set(asked.flatMap((a) => answeredBy(a) ?? []))],
  };
});
