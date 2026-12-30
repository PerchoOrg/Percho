import { cutPath } from '@/lib/share/share-cut';
import { describe, expect, it } from 'vitest';
import { type Cut, countingCuts, filmOfShareFile, shareFilesToGo } from './stored-files';

const now = Date.parse('2026-12-30T00:00:00Z');
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const AGENT = '11111111-2222-3333-4444-555555555555';

describe('the share files that can go', () => {
  const file = (path: string, createdAt = '2026-12-20T00:00:00Z') => ({
    path,
    bytes: 1,
    createdAt,
  });
  const none = new Set<string>();

  it('knows the names the share job writes, and no other', () => {
    expect(filmOfShareFile(cutPath(A))).toBe(A);
    expect(filmOfShareFile(cutPath(A, AGENT))).toBe(A);
    for (const other of [
      `clips/${A}.mp4`,
      `share-cuts/${A}.jpg`,
      'share-cuts/upload.mp4',
      `share-cuts/${A}/notes.mp4`,
      `x/share-cuts/${A}.mp4`,
    ])
      expect(filmOfShareFile(other)).toBeNull();
  });

  it('is one whose film is gone, with or without an agent’s card', () => {
    const gone = [file(cutPath(A)), file(cutPath(A, AGENT))];
    expect(shareFilesToGo(gone, new Set([B]), none, now)).toEqual(gone);
  });

  it('is never one whose film Stream still has, or a row still names', () => {
    expect(shareFilesToGo([file(cutPath(A))], new Set([A]), none, now)).toEqual([]);
    expect(shareFilesToGo([file(cutPath(A))], none, new Set([A]), now)).toEqual([]);
  });

  it('is never one made today, one with no date, or a file it does not know', () => {
    const kept = [
      file(cutPath(A), '2026-12-29T12:00:00Z'),
      file(cutPath(B), ''),
      file('share-cuts/upload.mp4'),
    ];
    expect(shareFilesToGo(kept, none, none, now)).toEqual([]);
  });
});

describe('the cuts whose shots keep their files', () => {
  const cut = (id: string, over: Partial<Cut> = {}): Cut => ({
    id,
    film: 'community:1',
    spotlight: false,
    status: 'ready',
    created_at: '2026-12-10T00:00:00Z',
    updated_at: '2026-12-10T00:00:00Z',
    ...over,
  });
  const ids = (cuts: Cut[]) => [...countingCuts(cuts, now)].sort();

  it('is the film on show, not the one it replaced', () => {
    expect(ids([cut('old'), cut('shown', { created_at: '2026-12-12T00:00:00Z' })])).toEqual([
      'shown',
    ]);
  });

  it('is each film’s own newest, however old', () => {
    expect(ids([cut('a'), cut('b', { film: 'city:1' }), cut('c', { film: 'area:1' })])).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('is every cut still to be made, and one that failed this week', () => {
    expect(
      ids([
        cut('shown'),
        cut('held', { status: 'held' }),
        cut('pending', { status: 'pending' }),
        cut('processing', { status: 'processing' }),
        cut('failed-now', { status: 'failed', updated_at: '2026-12-29T00:00:00Z' }),
        cut('failed-long-ago', { status: 'failed' }),
      ]),
    ).toEqual(['failed-now', 'held', 'pending', 'processing', 'shown']);
  });

  it('is a trial off air beside the film on show, the last one written of them', () => {
    const off = { created_at: '2026-09-01T00:00:00+00:00' };
    expect(
      ids([
        cut('shown'),
        cut('trial-1', { ...off, updated_at: '2026-12-11T00:00:00Z' }),
        cut('trial-2', { ...off, updated_at: '2026-12-12T00:00:00Z' }),
      ]),
    ).toEqual(['shown', 'trial-2']);
  });

  it('is every cut of a Spotlight, and any film’s of the last three days', () => {
    expect(
      ids([
        cut('percho-voice', { film: 'spotlight:1', spotlight: true }),
        cut('own-voice', {
          film: 'spotlight:1',
          spotlight: true,
          created_at: '2026-12-11T00:00:00Z',
        }),
        cut('replaced-yesterday', { created_at: '2026-12-28T00:00:00Z' }),
        cut('shown', { created_at: '2026-12-29T00:00:00Z' }),
      ]),
    ).toEqual(['own-voice', 'percho-voice', 'replaced-yesterday', 'shown']);
  });
});
