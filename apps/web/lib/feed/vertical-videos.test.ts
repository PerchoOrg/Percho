import type { TypedClient } from '@/lib/supabase/server';
import { describe, expect, it } from 'vitest';
import {
  type AssemblyRow,
  fetchFilmCuts,
  fetchVerticalVideos,
  filmedCommunityIds,
  listCommunityFilms,
  pickCommunityAssemblies,
  playingCuts,
} from './vertical-videos';

const row = (community: string, uid: string, agentFilm: string | null = null): AssemblyRow => ({
  community_id: community,
  cf_stream_uid: uid,
  created_at: '2026-11-29T00:00:00Z',
  ordered_clips: [],
  agent_film_id: agentFilm,
});

describe('pickCommunityAssemblies', () => {
  it("keeps Percho's own film over a newer agent's Spotlight", () => {
    const won = pickCommunityAssemblies([row('a', 'spotlight', 'f1'), row('a', 'percho')]);
    expect(won.get('a')).toMatchObject({ uid: 'percho', agentFilmId: null });
  });

  it('plays the newest Spotlight where Percho has no film', () => {
    const won = pickCommunityAssemblies([row('b', 'new', 'f2'), row('b', 'old', 'f1')]);
    expect(won.get('b')).toMatchObject({ uid: 'new', agentFilmId: 'f2' });
  });

  it('keeps the newest of several Percho cuts and skips rows with no stream', () => {
    const won = pickCommunityAssemblies([
      { ...row('c', 'x'), cf_stream_uid: null },
      row('c', 'newest'),
      row('c', 'older'),
    ]);
    expect(won.get('c')?.uid).toBe('newest');
  });

  it('says whether the playing cut carries the talking portrait', () => {
    const won = pickCommunityAssemblies([
      { ...row('d', 'with', 'f3'), portrait: true },
      row('e', 'without', 'f4'),
    ]);
    expect(won.get('d')?.portrait).toBe(true);
    expect(won.get('e')?.portrait).toBe(false);
  });
});

describe('listCommunityFilms', () => {
  const uids = (rows: AssemblyRow[] | undefined) => rows?.map((r) => r.cf_stream_uid);

  it("lists Percho's newest cut first, then each Spotlight, the earliest live first", () => {
    const films = listCommunityFilms(
      [row('a', 'late', 'f2'), row('a', 'early', 'f1'), row('a', 'percho'), row('a', 'percho-old')],
      new Map([
        ['f1', '2026-11-01T00:00:00Z'],
        ['f2', '2026-11-20T00:00:00Z'],
      ]),
    );
    expect(uids(films.get('a'))).toEqual(['percho', 'early', 'late']);
  });

  it('lists a community with one film, and skips rows with no stream', () => {
    const films = listCommunityFilms(
      [{ ...row('b', 'x', 'f3'), cf_stream_uid: null }, row('b', 'only', 'f4')],
      new Map(),
    );
    expect(uids(films.get('b'))).toEqual(['only']);
  });
});

describe('playingCuts', () => {
  const film = (id: string, status: string, active = true) => ({
    id,
    active,
    status,
    assembly_id: `cut-${id}`,
  });

  it('plays a published Spotlight and holds one still waiting to be watched', () => {
    const playing = playingCuts([film('a', 'live'), film('b', 'submitted')]);
    expect(playing.get('a')).toBe('cut-a');
    expect(playing.get('b')).toBeNull();
  });

  it('plays nothing of a Spotlight its agent switched off', () => {
    expect(playingCuts([film('a', 'live', false)]).get('a')).toBeNull();
  });
});

describe('fetchVerticalVideos', () => {
  // A stand-in client: every query on a table resolves to that table's rows.
  const clientWith = (tables: Record<string, unknown[]>) => {
    const read: string[] = [];
    const ins: [string, string, unknown][] = [];
    const query = (table: string) => {
      const q: Record<string, unknown> = {
        // biome-ignore lint/suspicious/noThenProperty: a Supabase query is awaited, so its stand-in must be too.
        then: (done: (r: { data: unknown[]; error: null }) => void) =>
          done({ data: tables[table] ?? [], error: null }),
      };
      for (const step of ['select', 'eq', 'order']) q[step] = () => q;
      q.range = (from: number, to: number) => ({
        // biome-ignore lint/suspicious/noThenProperty: as above.
        then: (done: (r: { data: unknown[]; error: null }) => void) =>
          done({ data: (tables[table] ?? []).slice(from, to + 1), error: null }),
      });
      q.in = (column: string, values: unknown) => {
        ins.push([table, column, values]);
        return q;
      };
      return q;
    };
    const client = {
      from: (table: string) => {
        read.push(table);
        return query(table);
      },
    } as unknown as TypedClient;
    return { client, read, ins };
  };

  it('plays a community only its ready assembly — no older video stands in', async () => {
    const { client, read } = clientWith({
      community_cuts_in_use: [{ ...row('a', 'film'), id: '1' }],
      // What a withdrawn community is left with (phase530): neither may play.
      generated_videos: [{ community_id: 'b', cf_stream_uid: 'bucket', created_at: '2026-08-01' }],
      ai_tour_videos: [{ community_id: 'b', storage_path: 'b/old.mp4', created_at: '2026-08-15' }],
    });
    const videos = await fetchVerticalVideos(client);
    expect([...videos.byCommunity]).toEqual([['a', 'film']]);
    expect(read).not.toContain('generated_videos');
    expect(read).not.toContain('ai_tour_videos');
  });

  it('reads the shot lists of the cuts that play only (phase1050)', async () => {
    const { client, ins } = clientWith({
      community_cuts_in_use: [
        { ...row('a', 'new'), id: 'new' },
        { ...row('b', 'spotlight', 'f1'), id: 'spotlight' },
        { ...row('b', 'unpublished', 'f2'), id: 'unpublished' },
      ],
      agent_films: [
        { id: 'f1', active: true, status: 'live', assembly_id: 'spotlight', live_at: null },
        { id: 'f2', active: true, status: 'submitted', assembly_id: 'unpublished', live_at: null },
      ],
    });
    const videos = await fetchVerticalVideos(client);
    expect(ins.filter(([table]) => table === 'community_cut_shots')).toEqual([
      ['community_cut_shots', 'id', ['new', 'spotlight']],
    ]);
    expect([...videos.byCommunity]).toEqual([
      ['a', 'new'],
      ['b', 'spotlight'],
    ]);
  });

  it('names the filmed communities without a shot list, in the order the films come', async () => {
    const { client, read } = clientWith({
      community_cuts_in_use: [
        { ...row('b', 'spotlight', 'f1'), id: 'spotlight' },
        { ...row('c', 'off', 'f2'), id: 'off' },
        { ...row('a', 'own'), id: 'own' },
      ],
      agent_films: [
        {
          id: 'f1',
          active: true,
          status: 'live',
          assembly_id: 'spotlight',
          live_at: null,
        },
        {
          id: 'f2',
          active: false,
          status: 'live',
          assembly_id: 'off',
          live_at: null,
        },
      ],
    });
    const cuts = await fetchFilmCuts(client);
    expect(filmedCommunityIds(cuts)).toEqual(['a', 'b']);
    expect(read).not.toContain('community_cut_shots');
    const videos = await fetchVerticalVideos(client, undefined, Promise.resolve(cuts));
    expect([...videos.byCommunity.keys()]).toEqual(['a', 'b']);
  });

  it("joins the places' categories for a page, never for every film (phase1590)", async () => {
    const tables = {
      community_cuts_in_use: [{ ...row('a', 'film'), id: '1' }],
      community_cut_shots: [
        {
          id: '1',
          ordered_clips: [{ poi_id: 'p', poi_name: 'Park', duration_s: 4 }],
          cues: null,
        },
      ],
      community_pois: [{ community_id: 'a', poi_id: 'p', intent_bucket: 'outdoor' }],
    };
    const all = clientWith(tables);
    const every = await fetchVerticalVideos(all.client);
    expect(every.segmentsByCommunity.get('a')?.[0]).toMatchObject({
      name: 'Park',
    });
    expect(all.read).not.toContain('community_pois');
    const page = await fetchVerticalVideos(clientWith(tables).client, {
      communityIds: ['a'],
    });
    expect(page.segmentsByCommunity.get('a')?.[0]?.bucket).toBe('outdoor');
  });

  it('reads past the first thousand cuts (phase1129)', async () => {
    const cuts = Array.from({ length: 1001 }, (_, i) => ({
      ...row(`c${i}`, `u${i}`),
      id: `${i}`,
    }));
    const videos = await fetchVerticalVideos(clientWith({ community_cuts_in_use: cuts }).client);
    expect(videos.byCommunity.get('c1000')).toBe('u1000');
  });

  it("reads a place's own films only, and homes' films when asked (phase1129)", async () => {
    const own = clientWith({
      community_cuts_in_use: [{ ...row('a', 'film'), id: '1' }],
    });
    await fetchVerticalVideos(own.client, { communityIds: ['a'] });
    expect(own.ins[0]).toEqual(['community_cuts_in_use', 'community_id', ['a']]);
    expect(own.read).not.toContain('listing_videos');

    const withHomes = clientWith({
      listing_videos: [{ listing_id: 'h', cf_video_id: 'home', sort_order: 0 }],
    });
    const videos = await fetchVerticalVideos(withHomes.client, {
      communityIds: ['a'],
      listings: true,
    });
    expect(videos.byListing.get('h')).toBe('home');
  });
});
