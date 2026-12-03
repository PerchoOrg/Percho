import { describe, expect, it } from 'vitest';
import { buildLibrary, currentUses, libraryCounts, titleFromFile } from './library';

const files = [
  { palette: 'acoustic', file: '08-wholesome.mp3' },
  { palette: 'acoustic', file: '64-absolutesound-vocal-background-music-562024.mp3' },
  { palette: 'piano', file: 'ai-piano-still-1.mp3' },
  { palette: 'piano', file: 'ai-piano-still-2.mp3' },
  { palette: 'electronic', file: 'old.mp3' },
];
const meta = (title: string) => ({
  title,
  vibe: 'piano' as const,
  role: 'bed' as const,
  energy: 'still' as const,
  tags: ['calm'],
  source: 'lyria',
  created_at: '2026-09-01T00:00:00Z',
});
const state = {
  rejected: ['electronic/old.mp3'],
  pending: ['piano/ai-piano-still-2.mp3'],
  meta: {
    'piano/ai-piano-still-1.mp3': meta('Warm Welcome'),
    'piano/ai-piano-still-2.mp3': meta('Warm Welcome'),
  },
  seconds: { 'acoustic/08-wholesome.mp3': 132, 'piano/ai-piano-still-1.mp3': 60 },
};
const uses = [
  { path: 'acoustic/08-wholesome.mp3', at: '2026-11-01T00:00:00Z' },
  { path: 'acoustic/08-wholesome.mp3', at: '2026-12-01T00:00:00Z' },
  { path: 'piano/ai-piano-still-2.mp3', at: '2026-11-20T00:00:00Z' },
];

describe('titleFromFile', () => {
  it('drops the number and the extension', () => {
    expect(titleFromFile('08-wholesome.mp3')).toBe('Wholesome');
    expect(titleFromFile('just-keep-walking.mp3')).toBe('Just Keep Walking');
  });
});

describe('buildLibrary', () => {
  const lib = buildLibrary(files, state, uses);
  const at = (path: string) => lib.find((t) => t.path === path);

  it('gives every file a row with its status', () => {
    expect(lib.map((t) => t.status)).toEqual([
      'approved',
      'approved',
      'approved',
      'review',
      'rejected',
    ]);
  });

  it('counts the films that use a track and when one last did', () => {
    expect(at('acoustic/08-wholesome.mp3')).toMatchObject({
      title: 'Wholesome',
      uses: 2,
      lastUsedAt: '2026-12-01T00:00:00Z',
      seconds: 132,
      flags: [],
    });
  });

  it('flags what is worth a second look', () => {
    expect(at('acoustic/64-absolutesound-vocal-background-music-562024.mp3')?.flags).toEqual([
      '"vocal" in the file name',
      'never used',
    ]);
    expect(at('piano/ai-piano-still-1.mp3')?.flags).toEqual([
      'same title as another track',
      'never used',
      'short — loops in most films',
    ]);
    expect(at('piano/ai-piano-still-2.mp3')?.flags).toEqual([
      'same title as another track',
      'in a film, but not approved',
    ]);
  });

  it('does not flag a rejected track for its title', () => {
    expect(at('electronic/old.mp3')?.flags).toEqual([]);
  });
});

describe('libraryCounts', () => {
  it('counts by status and how concentrated use is', () => {
    expect(libraryCounts(buildLibrary(files, state, uses))).toEqual({
      total: 5,
      review: 1,
      approved: 3,
      rejected: 1,
      neverUsed: 2,
      topFiveShare: 1,
    });
  });

  it('has no share when nothing was used', () => {
    expect(libraryCounts(buildLibrary(files, state, [])).topFiveShare).toBeNull();
  });
});

describe('currentUses', () => {
  const cut = (film: string, path: string | null, createdAt: string, c = '') => ({
    film,
    cut: c,
    path,
    createdAt,
    at: createdAt,
  });

  it('counts a film cut many times once, on the track it plays now', () => {
    const uses = currentUses([
      cut('city a', 'acoustic/old.mp3', '2026-11-01'),
      cut('city a', 'acoustic/old.mp3', '2026-11-02'),
      cut('city a', 'acoustic/new.mp3', '2026-11-03'),
      cut('community b', 'acoustic/old.mp3', '2026-11-01'),
    ]);
    expect(uses.map((u) => u.path).sort()).toEqual(['acoustic/new.mp3', 'acoustic/old.mp3']);
  });

  it("counts a home's two surfaces on one track as one film", () => {
    const uses = currentUses([
      cut('home h', 'acoustic/a.mp3', '2026-11-01', 'ios'),
      cut('home h', 'acoustic/a.mp3', '2026-11-01', 'web'),
    ]);
    expect(uses).toHaveLength(1);
  });

  it('leaves out a film whose newest cut names no track', () => {
    expect(
      currentUses([
        cut('city a', 'acoustic/a.mp3', '2026-11-01'),
        cut('city a', null, '2026-11-02'),
      ]),
    ).toEqual([]);
  });
});
