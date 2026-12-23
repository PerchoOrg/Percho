import { describe, expect, it } from 'vitest';
import { STUCK_AFTER_MS, foldTourActivity, sortByLastActivity, tourState } from './tour-index';

const C = '11111111-1111-1111-1111-111111111111';
const D = '22222222-2222-2222-2222-222222222222';

describe('foldTourActivity', () => {
  it('takes the stage from the newest run, whatever order rows arrive in', () => {
    const m = foldTourActivity({
      runs: [
        { community_id: C, status: 'assembled', updated_at: '2026-08-19T06:34:53.550+00:00' },
        { community_id: C, status: 'review', updated_at: '2026-08-21T21:21:44.226+00:00' },
        { community_id: C, status: 'failed', updated_at: '2026-08-20T07:20:32.224+00:00' },
      ],
      assemblies: [],
      pois: [],
    });
    expect(m.get(C)?.stage).toBe('review');
    expect(m.get(C)?.runCount).toBe(3);
  });

  it('compares timestamps as instants, not strings', () => {
    // Runs stamp 3 fractional digits, assemblies 6. Lexicographically
    // '…03.248644+00:00' > '…03.4+00:00', which is the wrong instant.
    const m = foldTourActivity({
      runs: [
        { community_id: C, status: 'old', updated_at: '2026-08-21T07:53:03.248644+00:00' },
        { community_id: C, status: 'new', updated_at: '2026-08-21T07:53:03.4+00:00' },
      ],
      assemblies: [],
      pois: [],
    });
    expect(m.get(C)?.stage).toBe('new');
    expect(m.get(C)?.lastActivityAt).toBe('2026-08-21T07:53:03.4+00:00');
  });

  it('counts ready and failed assemblies, ignoring in-flight ones', () => {
    const m = foldTourActivity({
      runs: [],
      assemblies: [
        { community_id: C, status: 'ready', updated_at: '2026-08-21T07:53:03.248644+00:00' },
        { community_id: C, status: 'ready', updated_at: '2026-08-21T07:30:20.890963+00:00' },
        { community_id: C, status: 'failed', updated_at: '2026-08-20T07:30:20.890963+00:00' },
        { community_id: C, status: 'processing', updated_at: '2026-08-22T07:30:20.890963+00:00' },
      ],
      pois: [],
    });
    expect(m.get(C)?.videosReady).toBe(2);
    expect(m.get(C)?.videosFailed).toBe(1);
    // …but a processing assembly is still activity.
    expect(m.get(C)?.lastActivityAt).toBe('2026-08-22T07:30:20.890963+00:00');
  });

  it('splits POIs into approved and total, per community', () => {
    const m = foldTourActivity({
      runs: [],
      assemblies: [],
      pois: [
        { community_id: C, status: 'approved' },
        { community_id: C, status: 'candidate' },
        { community_id: C, status: 'candidate' },
        { community_id: D, status: 'approved' },
      ],
    });
    expect(m.get(C)).toMatchObject({ poiCount: 3, poiApproved: 1 });
    expect(m.get(D)).toMatchObject({ poiCount: 1, poiApproved: 1 });
  });

  it('takes last activity from whichever table is newer', () => {
    const m = foldTourActivity({
      runs: [{ community_id: C, status: 'assembled', updated_at: '2026-08-19T06:00:00+00:00' }],
      assemblies: [{ community_id: C, status: 'ready', updated_at: '2026-08-21T07:00:00+00:00' }],
      pois: [],
    });
    expect(m.get(C)?.lastActivityAt).toBe('2026-08-21T07:00:00+00:00');
  });

  it('leaves communities with no tour rows out of the map entirely', () => {
    const m = foldTourActivity({ runs: [], assemblies: [], pois: [] });
    expect(m.size).toBe(0);
  });
});

describe('sortByLastActivity', () => {
  it('puts the newest first and nulls last', () => {
    const rows = [
      { id: 'a', lastActivityAt: '2026-08-19T06:00:00+00:00' },
      { id: 'b', lastActivityAt: null },
      { id: 'c', lastActivityAt: '2026-08-21T07:00:00+00:00' },
    ];
    expect(sortByLastActivity(rows).map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('does not mutate its input', () => {
    const rows = [
      { lastActivityAt: '2026-08-19T06:00:00+00:00' },
      { lastActivityAt: '2026-08-21T07:00:00+00:00' },
    ];
    sortByLastActivity(rows);
    expect(rows[0]?.lastActivityAt).toBe('2026-08-19T06:00:00+00:00');
  });
});

describe('tourState', () => {
  const NOW = Date.parse('2026-12-03T12:00:00.000Z');
  const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
  const state = (
    runs: { status: string; updated_at: string }[],
    assemblies: {
      status: string;
      updated_at: string;
      error?: string | null;
      cf_stream_uid?: string;
    }[],
  ) =>
    tourState(
      foldTourActivity({
        runs: runs.map((r) => ({ community_id: 'c', ...r })),
        assemblies: assemblies.map((a) => ({ community_id: 'c', ...a })),
        pois: [],
      }).get('c'),
      NOW,
    );

  it('is none for a place the pipeline never touched', () => {
    expect(tourState(undefined, NOW)).toBe('none');
  });

  it('is researched, never stuck, when its run holds research and nothing after it', () => {
    const run = { community_id: 'c', status: 'researching', updated_at: ago(72) };
    const of = (researched: boolean | null) =>
      tourState(
        foldTourActivity({ runs: [{ ...run, researched }], assemblies: [], pois: [] }).get('c'),
        NOW,
      );
    expect(of(true)).toBe('researched');
    expect(of(null)).toBe('stuck');
  });

  it('is live when the newest cut is a finished film', () => {
    expect(
      state(
        [{ status: 'assembled', updated_at: ago(5) }],
        [
          { status: 'failed', updated_at: ago(30), error: 'ffmpeg' },
          { status: 'ready', updated_at: ago(5), cf_stream_uid: 'abc' },
        ],
      ),
    ).toBe('live');
  });

  it('is withdrawn when the owner took the newest film down, and that is not a failure', () => {
    const m = foldTourActivity({
      runs: [],
      assemblies: [
        { community_id: 'c', status: 'ready', updated_at: ago(90) },
        {
          community_id: 'c',
          status: 'failed',
          updated_at: ago(20),
          error: 'withdrawn 2026-12-02 by the owner (phase530)',
        },
      ],
      pois: [],
    });
    expect(tourState(m.get('c'), NOW)).toBe('withdrawn');
    expect(m.get('c')?.videosFailed).toBe(0);
  });

  it('is failed when the newest cut failed to render', () => {
    expect(
      state(
        [{ status: 'assembled', updated_at: ago(3) }],
        [{ status: 'failed', updated_at: ago(2), error: 'ffmpeg' }],
      ),
    ).toBe('failed');
  });

  it('is working while a run moves and stuck once it has sat a day', () => {
    expect(state([{ status: 'tagging', updated_at: ago(2) }], [])).toBe('working');
    expect(
      state([{ status: 'tagging', updated_at: ago(STUCK_AFTER_MS / 3_600_000 + 1) }], []),
    ).toBe('stuck');
  });

  it('says a place has no footage, not that it is stuck, when its plan found none', () => {
    const fold = (error?: string) => {
      const a = foldTourActivity({
        runs: [{ id: 'r1', community_id: 'c', status: 'review', updated_at: ago(90) }],
        assemblies: error
          ? [{ community_id: 'c', status: 'failed', updated_at: ago(200), error }]
          : [],
        pois: [],
      }).get('c');
      if (!a) throw new Error('not folded');
      return a;
    };
    expect(fold().runId).toBe('r1');
    expect(tourState(fold(), NOW)).toBe('stuck');
    const refused = 'no_community_footage';
    expect(tourState({ ...fold(), refused }, NOW)).toBe('noFootage');
    expect(tourState({ ...fold(), refused: 'narration_failed' }, NOW)).toBe('stuck');
    // Taken down on somebody's word stays that.
    expect(tourState({ ...fold('withdrawn by the owner'), refused }, NOW)).toBe('withdrawn');
  });

  it('follows an open storyboard, however long it waits, but for a film on show', () => {
    const at = (state: string, assemblies: Parameters<typeof foldTourActivity>[0]['assemblies']) =>
      tourState(
        foldTourActivity({
          runs: [{ community_id: 'c', status: 'tagging', updated_at: ago(90) }],
          assemblies,
          pois: [],
          boards: [{ community_id: 'c', state }],
        }).get('c'),
        NOW,
      );
    const down = { community_id: 'c', status: 'failed', updated_at: ago(200), error: 'withdrawn' };
    expect(at('review', [])).toBe('toReview');
    expect(at('review', [down])).toBe('toReview');
    expect(at('rendering', [])).toBe('working');
    expect(at('waiting', [])).toBe('noFootage');
    expect(at('review', [{ community_id: 'c', status: 'ready', updated_at: ago(200) }])).toBe(
      'live',
    );
  });

  it('keeps the film id of the newest cut', () => {
    const m = foldTourActivity({
      runs: [],
      assemblies: [
        { community_id: 'c', status: 'ready', updated_at: ago(1), cf_stream_uid: 'abc' },
      ],
      pois: [],
    });
    expect(m.get('c')?.lastCut).toEqual({ outcome: 'live', at: ago(1), uid: 'abc' });
  });
});
