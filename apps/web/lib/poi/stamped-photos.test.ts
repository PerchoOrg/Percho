import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The first byte says whether the file carries the mark; the look itself is `stamp-mark.test.ts`'s.
vi.mock('./stamp-mark', () => ({ hasStampMark: async (bytes: Uint8Array) => bytes[0] === 1 }));

const { stampedOf } = await import('./stamped-photos');

/** The library as `stampedOf` reads it: rows by id, and how often each file comes to nothing first. */
function library(
  rows: Array<{ id: string; source: string; marked: boolean }>,
  lost: Record<string, number> = {},
) {
  const reads: string[] = [];
  const sb = {
    from: () => ({
      select: () => ({
        neq: (_column: string, source: string) => ({
          in: async (_id: string, ids: string[]) => ({
            data: rows
              .filter((r) => r.source !== source && ids.includes(r.id))
              .map((r) => ({ id: r.id, storage_path: r.id })),
            error: null,
          }),
        }),
      }),
    }),
    storage: {
      from: () => ({
        download: async (path: string) => {
          reads.push(path);
          const left = lost[path] ?? 0;
          lost[path] = left - 1;
          if (left > 0) return { data: null };
          const marked = rows.find((r) => r.id === path)?.marked;
          return { data: new Blob([new Uint8Array([marked ? 1 : 0])]) };
        },
      }),
    },
  } as never;
  return { sb, reads };
}

describe('stampedOf', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('looks at every source, a listing as Google, and leaves a person’s upload to them', async () => {
    const { sb, reads } = library([
      { id: 'google', source: 'google_places', marked: true },
      { id: 'listing', source: 'community_site', marked: true },
      { id: 'clean', source: 'community_site', marked: false },
      { id: 'uploaded', source: 'agent_upload', marked: true },
    ]);
    expect(await stampedOf(sb, ['google', 'listing', 'clean', 'uploaded'])).toEqual([
      'google',
      'listing',
    ]);
    expect(reads.sort()).toEqual(['clean', 'google', 'listing']);
  });

  it('reads a file once, and says the same of it after', async () => {
    const { sb, reads } = library([{ id: 'once', source: 'google_places', marked: true }]);
    await stampedOf(sb, ['once']);
    expect(await stampedOf(sb, ['once'])).toEqual(['once']);
    expect(reads).toEqual(['once']);
  });

  it('asks again for a file that did not come, and says so when it never does', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { sb, reads } = library(
      [
        { id: 'late', source: 'google_places', marked: true },
        { id: 'gone', source: 'google_places', marked: true },
      ],
      { late: 1, gone: 99 },
    );
    const asked = stampedOf(sb, ['late', 'gone']);
    await vi.runAllTimersAsync();
    expect(await asked).toEqual(['late']);
    expect(reads.filter((r) => r === 'gone')).toHaveLength(3);
    expect(warned).toHaveBeenCalledOnce();
    expect(warned.mock.calls[0]?.[0]).toContain('gone');
  });
});
