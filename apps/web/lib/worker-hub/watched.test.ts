import { describe, expect, it } from 'vitest';
import { type HostWatched, parseDbDisk, voicesToday, watchedAlerts } from './watched';

const NOW = Date.parse('2026-12-25T20:00:00Z');
const FINE: HostWatched = {
  at: '2026-12-25T20:00:00Z',
  stream: { usedMin: 900, limitMin: 2000 },
  codex: { usedPct: 84, resetsAt: '2026-12-30T16:40:36Z' },
  db: { usedBytes: 2.6e9, totalBytes: 8.4e9 },
  files: { bytes: 90e9 },
  voice: { made: 393, spent: 1 },
  homes: { live: 2500, syncedAt: '2026-12-25T15:00:00Z', new24h: 4, new48h: 9 },
};
const said = (over: Partial<HostWatched>) =>
  watchedAlerts({ ...FINE, ...over }, NOW).map((a) => [a.level, a.code]);

describe('what is watched', () => {
  it('says nothing while there is room, and nothing of what could not be read', () => {
    expect(said({})).toEqual([]);
    expect(
      said({ stream: null, codex: null, db: null, files: null, voice: null, homes: null }),
    ).toEqual([]);
  });

  it('warns before video storage and the database disk are full, and emails when they are', () => {
    expect(said({ stream: { usedMin: 1800, limitMin: 2000 } })).toEqual([['warn', 'stream']]);
    expect(said({ stream: { usedMin: 1960, limitMin: 2000 } })).toEqual([['error', 'stream']]);
    expect(said({ db: { usedBytes: 7.4e9, totalBytes: 8.4e9 } })).toEqual([['warn', 'db-disk']]);
  });

  it('says what the files past the plan cost, and to leave the spend cap off', () => {
    const [a] = watchedAlerts({ ...FINE, files: { bytes: 170e9 } }, NOW);
    expect(a?.title).toBe('File storage is 170 GB; the plan includes 100');
    expect(a?.detail).toContain('$1.49 a month');
    expect(a?.detail).toContain('spend cap');
  });

  it('says when the Codex week and the day’s voices are gone', () => {
    expect(said({ codex: { usedPct: 100, resetsAt: null } })).toEqual([['warn', 'codex']]);
    expect(said({ voice: { made: 700, spent: 3 } })).toEqual([['warn', 'voice']]);
  });

  it('tells homes not updated from homes updated with none new', () => {
    const homes = { live: 2500, syncedAt: '2026-12-25T15:00:00Z', new24h: 0, new48h: 0 };
    expect(said({ homes })).toEqual([['warn', 'homes-none-new']]);
    expect(said({ homes: { ...homes, syncedAt: '2026-12-25T02:00:00Z' } })).toEqual([
      ['error', 'homes-stale'],
    ]);
  });
});

describe('voicesToday', () => {
  const row = (at: string, model: string, over: object = {}) =>
    JSON.stringify({ at, model, status: 200, ...over });

  it('counts a day that begins at midnight in California', () => {
    const ledger = [
      row('2026-12-25T07:59:00Z', 'flash'), // still the 24th there
      row('2026-12-25T08:01:00Z', 'flash'),
      row('2026-12-25T19:00:00Z', 'flash'),
      row('2026-12-25T19:00:00Z', 'pro', { status: 500 }),
      'not json',
      '',
    ].join('\n');
    expect(voicesToday(ledger, NOW)).toEqual({ made: 2, spent: 0 });
  });

  it('counts the models that said their day is spent, once each', () => {
    const ledger = [
      row('2026-12-25T10:00:00Z', 'flash'),
      row('2026-12-25T10:05:00Z', 'flash', { status: 429, spent: true }),
      row('2026-12-25T10:05:30Z', 'flash', { status: 429, spent: true }),
      row('2026-12-25T10:06:00Z', 'pro'),
    ].join('\n');
    expect(voicesToday(ledger, NOW)).toEqual({ made: 2, spent: 1 });
  });
});

describe('parseDbDisk', () => {
  it('reads the data disk and not the system’s', () => {
    const line = (name: string, mount: string, v: string) =>
      `${name}{service_type="db",device="/dev/x",mountpoint="${mount}"} ${v}`;
    const text = [
      '# HELP node_filesystem_size_bytes Filesystem size',
      line('node_filesystem_size_bytes', '/', '1.03e+10'),
      line('node_filesystem_size_bytes', '/data', '8.4e+09'),
      line('node_filesystem_avail_bytes', '/data', '5.8e+09'),
    ].join('\n');
    expect(parseDbDisk(text)).toEqual({ usedBytes: 2.6e9, totalBytes: 8.4e9 });
    expect(parseDbDisk('')).toBeNull();
  });
});
