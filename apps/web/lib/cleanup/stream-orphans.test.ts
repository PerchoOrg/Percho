import { describe, expect, it } from 'vitest';
import {
  type StreamAsset,
  buildRefMap,
  classifyStreamAssets,
  madeByPipeline,
  splitFilmCuts,
} from './stream-orphans';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-08-23T21:00:00Z');
// A cut the render worker uploaded — the only kind this panel may delete.
const asset = (uid: string, hoursAgo: number, duration: number | null = 30): StreamAsset => ({
  madeByPipeline: true,
  uid,
  created: new Date(NOW - hoursAgo * HOUR).toISOString(),
  duration,
  state: 'ready',
});

describe('classifyStreamAssets', () => {
  it('splits live, superseded and unreferenced', () => {
    const report = classifyStreamAssets({
      assets: [asset('a', 48), asset('b', 48), asset('c', 48)],
      refs: buildRefMap({ live: ['a'], assemblies: ['b'] }),
      now: NOW,
    });
    expect(report.assets.map((a) => a.klass)).toEqual(['live', 'superseded', 'unreferenced']);
    expect(report.buckets.live.count).toBe(1);
    expect(report.buckets.superseded.count).toBe(1);
    expect(report.buckets.unreferenced.count).toBe(1);
  });

  it('never offers a live asset for deletion, however old', () => {
    const report = classifyStreamAssets({
      assets: [asset('a', 24 * 365)],
      refs: buildRefMap({ live: ['a'], assemblies: ['a'] }),
      now: NOW,
    });
    expect(report.deletable).toEqual([]);
  });

  it('holds back anything younger than the age floor', () => {
    // The assembly step uploads, waits for Stream to encode, then patches the
    // video row: a cut minutes old can look unreferenced and not be.
    const report = classifyStreamAssets({
      assets: [asset('fresh', 2), asset('old', 30)],
      refs: new Map(),
      now: NOW,
    });
    expect(report.deletable.map((a) => a.uid)).toEqual(['old']);
  });

  it('prices storage at Cloudflare rates', () => {
    // 2 × 30 min = 60 min = $0.30/month.
    const report = classifyStreamAssets({
      assets: [asset('a', 48, 1800), asset('b', 48, 1800)],
      refs: new Map(),
      now: NOW,
    });
    expect(report.buckets.unreferenced.minutes).toBe(60);
    expect(report.buckets.unreferenced.usdPerMonth).toBeCloseTo(0.3, 5);
  });

  it('counts a still-processing video as zero minutes rather than crashing', () => {
    const report = classifyStreamAssets({
      assets: [asset('a', 48, null)],
      refs: new Map(),
      now: NOW,
    });
    expect(report.buckets.unreferenced.minutes).toBe(0);
  });
});

describe('buildRefMap', () => {
  it('lets live win over superseded for the same uid', () => {
    // The current cut is both the newest assembly row AND the one the video
    // row plays; it must never be classed as superseded.
    const refs = buildRefMap({ live: ['x'], assemblies: ['x'] });
    expect(refs.get('x')).toBe('live');
  });

  it('ignores nulls from nullable uid columns', () => {
    const refs = buildRefMap({ live: [null, undefined, 'a'], assemblies: [null] });
    expect([...refs.keys()]).toEqual(['a']);
  });
});

describe('splitFilmCuts', () => {
  const cut = (film: string, created_at: string, uid: string | null, status = 'ready') => ({
    film,
    status,
    created_at,
    cf_stream_uid: uid,
  });

  it("keeps each film's newest ready cut and retires the ones before it", () => {
    const { live, superseded } = splitFilmCuts([
      cut('community:a', '2026-08-20', 'a1'),
      cut('community:a', '2026-12-02', 'a2'),
      cut('city:c', '2026-11-20', 'c1'),
      cut('city:c', '2026-12-03', 'c2'),
    ]);
    expect(live.sort()).toEqual(['a2', 'c2']);
    expect(superseded.sort()).toEqual(['a1', 'c1']);
  });

  it('does not count a failed or queued cut as the one on show', () => {
    const { live, superseded } = splitFilmCuts([
      cut('community:a', '2026-12-01', 'a1'),
      cut('community:a', '2026-12-03', 'a2', 'failed'),
      cut('community:a', '2026-12-04', null, 'pending'),
    ]);
    expect(live).toEqual(['a1']);
    expect(superseded).toEqual(['a2']);
  });

  it("keeps every cut of an agent's Spotlight", () => {
    const { live, superseded } = splitFilmCuts([
      cut('spotlight:f', '2026-11-29', 's1'),
      cut('spotlight:f', '2026-12-01', 's2'),
    ]);
    expect(live.sort()).toEqual(['s1', 's2']);
    expect(superseded).toEqual([]);
  });

  it('keeps a replaced cut a queued re-cut is about to take its sound from', () => {
    const { live } = splitFilmCuts([
      cut('community:a', '2026-12-01', 'a1'),
      cut('community:a', '2026-12-02', 'a2'),
      { ...cut('community:a', '2026-12-03', null, 'held'), audio_from: 'a1' },
    ]);
    expect(live.sort()).toEqual(['a1', 'a2']);
  });

  it('and one whose picture it is about to take', () => {
    const { live } = splitFilmCuts([
      cut('city:a', '2026-12-01', 'a1'),
      cut('city:a', '2026-12-02', 'a2'),
      { ...cut('city:a', '2026-12-03', null, 'pending'), picture_from: 'a1' },
    ]);
    expect(live.sort()).toEqual(['a1', 'a2']);
  });
});

describe('only what the pipeline made can be deleted', () => {
  it("knows the render worker's stamp and nothing else", () => {
    expect(madeByPipeline({ scope: 'community_tour_assemble' })).toBe(true);
    expect(madeByPipeline({ scope: 'city_tour_assemble' })).toBe(true);
    // A direct upload: an agent's footage, a buyer's contribution, a listing video.
    expect(madeByPipeline({ maxDurationSeconds: '600' })).toBe(false);
    expect(madeByPipeline({ scope: 'agent_film_media' })).toBe(false);
    expect(madeByPipeline(null)).toBe(false);
    expect(madeByPipeline(undefined)).toBe(false);
  });

  it('never offers an upload nothing points at, however old', () => {
    const old = '2026-01-01T00:00:00Z';
    const report = classifyStreamAssets({
      assets: [
        { uid: 'upload', created: old, duration: 60, state: 'ready', madeByPipeline: false },
        { uid: 'unknown', created: old, duration: 60, state: 'ready' },
        { uid: 'old-cut', created: old, duration: 60, state: 'ready', madeByPipeline: true },
      ],
      refs: buildRefMap({ live: [], assemblies: ['old-cut'] }),
      now: Date.parse('2026-12-03T00:00:00Z'),
    });
    expect(report.deletable.map((a) => a.uid)).toEqual(['old-cut']);
  });

  it('takes a replaced cut as the pipeline own without the stamp, and nothing else (phase1069.15)', () => {
    const old = '2026-01-01T00:00:00Z';
    const report = classifyStreamAssets({
      assets: [
        { uid: 'replaced', created: old, duration: 60, state: 'ready' },
        { uid: 'playing', created: old, duration: 60, state: 'ready' },
        { uid: 'loose', created: old, duration: 60, state: 'ready' },
        { uid: 'just-replaced', created: '2026-12-02T12:00:00Z', duration: 60, state: 'ready' },
      ],
      refs: buildRefMap({ live: ['playing'], assemblies: ['replaced', 'just-replaced'] }),
      now: Date.parse('2026-12-03T00:00:00Z'),
    });
    expect(report.deletable.map((a) => a.uid)).toEqual(['replaced']);
  });
});
