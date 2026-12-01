import { describe, expect, it } from 'vitest';
import { type AssemblyRow, listCommunityFilms, pickCommunityAssemblies } from './vertical-videos';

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
