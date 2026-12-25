/**
 * A photo refused for every film leaves the boards already open (phase1280):
 * the owner had sent one picture of Piedmont Park back from four boards, each
 * planned before his first refusal.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { toSwap } from './board-view';
import { passBoard, sendBack, swapRefused, sweepRefused } from './boards';
import { swapNote } from './mac';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

/** The PostgREST calls these functions make, over rows in memory. */
function db(tables: Tables) {
  const from = (table: string) => {
    let kept = tables[table] ?? [];
    let change: Row | null = null;
    const keep = (test: (r: Row) => boolean) => {
      kept = kept.filter(test);
      return chain;
    };
    const run = () => {
      if (change) for (const r of kept) Object.assign(r, change);
      return { data: kept.map((r) => ({ ...r })), error: null };
    };
    const chain = {
      select: () => chain,
      eq: (k: string, v: unknown) => keep((r) => r[k] === v),
      in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
      gt: (k: string, v: string) => keep((r) => String(r[k] ?? '') > v),
      like: (k: string, v: string) =>
        keep((r) => String(r[k] ?? '').startsWith(v.replace(/%$/, ''))),
      overlaps: (k: string, v: string[]) =>
        keep((r) => (r[k] as string[]).some((x) => v.includes(x))),
      // Only the hold filter: nobody's, or left alone past the hold time.
      or: (filter: string) => {
        const stale = filter.split('held_at.lt.')[1] as string;
        return keep((r) => r.held_by === null || String(r.held_at) < stale);
      },
      update: (v: Row) => {
        change = v;
        return chain;
      },
      insert: (v: Row | Row[]) => {
        tables[table] = [...(tables[table] ?? []), ...[v].flat()];
        return Promise.resolve({ error: null });
      },
      upsert: () => Promise.resolve({ error: null }),
      maybeSingle: () => Promise.resolve({ ...run(), data: run().data[0] ?? null }),
      // biome-ignore lint/suspicious/noThenProperty: a PostgREST query is awaited as it stands
      then: (done: (r: ReturnType<typeof run>) => unknown) => Promise.resolve(run()).then(done),
    };
    return chain;
  };
  return { from } as unknown as Parameters<typeof passBoard>[0];
}

const HOUR = 60 * 60_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const board = (id: string, photo_ids: string[], more: Row = {}): Row => ({
  id,
  kind: 'community',
  community_id: `of-${id}`,
  city_id: null,
  state: 'review',
  photo_ids,
  created_at: ago(10 * HOUR),
  held_by: null,
  held_at: null,
  ...more,
});
const photo = (id: string, more: Row = {}): Row => ({
  id,
  status: 'approved',
  rejection_reason: null,
  reviewed_at: null,
  ...more,
});
const refused = { status: 'rejected', rejection_reason: 'board: Blurry', reviewed_at: ago(HOUR) };

let t: Tables;
const state = (id: string) => t.film_boards?.find((b) => b.id === id)?.state;
const asked = () =>
  (t.host_commands ?? []).map((c) => `${c.target} ${(c.args as { boardId: string }).boardId}`);
beforeEach(() => {
  t = {
    film_boards: [
      board('spire', ['park', 'pool']),
      board('viewpoint', ['museum', 'park']),
      board('suwanee', ['lake']),
    ],
    poi_photos: ['park', 'pool', 'museum', 'lake'].map((id) => photo(id)),
  };
});

describe('a photo sent back for what it is', () => {
  it('leaves every other board waiting with it, and no board without it', async () => {
    await sendBack(db(t), 'spire', 'me', 'user', [{ position: 1, reason: 'Other: the photo' }]);
    expect(state('spire')).toBe('fixing');
    expect(state('viewpoint')).toBe('fixing');
    expect(state('suwanee')).toBe('review');
    expect(asked()).toEqual(['replan spire', 'replan viewpoint']);
  });

  it('stays on the others when it was only not right for that film', async () => {
    await sendBack(db(t), 'spire', 'me', 'user', [
      { position: 1, reason: 'Other: not for this film' },
    ]);
    expect(state('viewpoint')).toBe('review');
    expect(asked()).toEqual(['replan spire']);
  });

  it('leaves a board somebody is marking to them, until they have been gone half an hour', async () => {
    t.poi_photos = [photo('park', refused), photo('museum')];
    const viewpoint = t.film_boards?.[1] as Row;
    Object.assign(viewpoint, { held_by: 'me', held_at: ago(60_000) });
    expect(await swapRefused(db(t), ['park'], null)).toBe(1);
    expect(state('viewpoint')).toBe('review');
    viewpoint.held_at = ago(HOUR);
    expect(await swapRefused(db(t), ['park'], null)).toBe(1);
    expect(state('viewpoint')).toBe('fixing');
  });
});

describe('the Mac’s sweep', () => {
  it('takes what a person refused in the last day, and nothing the pipeline dropped', async () => {
    t.poi_photos = [
      photo('park', { ...refused, reviewed_at: ago(2 * 24 * HOUR) }),
      photo('lake', { ...refused, rejection_reason: 'tagger-unusable' }),
    ];
    expect(await sweepRefused(db(t))).toBe(0);
    t.poi_photos = [photo('park', refused)];
    expect(await sweepRefused(db(t))).toBe(2);
    expect(await sweepRefused(db(t))).toBe(0);
  });
});

describe('a pass', () => {
  it('renders a board as shown', async () => {
    expect(await passBoard(db(t), 'spire', 'me', 'user')).toEqual({ swapping: 0 });
    expect(state('spire')).toBe('rendering');
    expect(asked()).toEqual(['render spire']);
  });

  it('has a photo refused elsewhere swapped first', async () => {
    t.poi_photos = [photo('park', refused), photo('pool')];
    expect(await passBoard(db(t), 'spire', 'me', 'user')).toEqual({ swapping: 1 });
    expect(state('spire')).toBe('fixing');
    expect(t.film_boards?.[0]?.passed_by).toBe('me');
    expect(asked()).toEqual(['replan spire']);
  });
});

describe('toSwap', () => {
  const at = '2026-12-25T08:00:00+00:00';
  const shown = { kind: 'community', created_at: at, photo_ids: ['a', 'b'] };
  it('counts a community’s whenever they were refused, a city’s only since its board opened', () => {
    const before = new Map([['b', '2026-12-25T07:59:59.9+00:00']]);
    const after = new Map([['b', '2026-12-25T08:00:01.2+00:00']]);
    expect(toSwap(shown, before)).toEqual(['b']);
    expect(toSwap({ ...shown, kind: 'city' }, before)).toEqual([]);
    expect(toSwap({ ...shown, kind: 'city' }, after)).toEqual(['b']);
    // An area's board is re-planned the city's way (phase1303).
    expect(toSwap({ ...shown, kind: 'area' }, before)).toEqual([]);
    expect(toSwap({ ...shown, kind: 'area' }, after)).toEqual(['b']);
    expect(toSwap(shown, new Map())).toEqual([]);
  });
});

describe('swapNote', () => {
  const was = { photo_ids: ['a', 'b', 'c'], note: 'Lines kept.' };
  it('says which shots left a board nobody marked, and keeps its note', () => {
    expect(swapNote(was, new Set(), ['b'])).toBe(
      'Lines kept. Taken out, refused on another film: shot 2 of the last version.',
    );
  });
  it('names only what the reviewer did not mark, and nothing for a plain send-back', () => {
    expect(swapNote(was, new Set(['a']), ['a', 'b', 'c'])).toBe(
      'Taken out, refused on another film: shots 2, 3 of the last version.',
    );
    expect(swapNote(was, new Set(['a']), ['a'])).toBeNull();
  });
});
