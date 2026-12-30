import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type ClipRow,
  type CutShot,
  type KeptFile,
  askedOf,
  clipForShot,
  driftOfCut,
  keptPath,
  prunable,
  variantOfKey,
  variantOfShot,
} from './clip-files';
import { renderKey } from './tour-steps/generate';

/** The cases the render worker's own lookup is held to (`clip_files.py`). */
const FIXTURE = JSON.parse(
  readFileSync(
    join(process.cwd(), '../../scripts/render-worker/tests/fixtures/clip_lookup_cases.json'),
    'utf8',
  ),
) as {
  paths: Array<{ photo: string; engine: string; key: string | null }>;
  cases: Array<{
    name: string;
    shot: CutShot;
    city: boolean;
    ready: ClipRow[];
    kept: KeptFile[];
    how: string;
    path: string | null;
  }>;
};

describe('the clip a shot plays', () => {
  for (const c of FIXTURE.cases) {
    it(c.name, () => {
      expect(clipForShot(c.shot, c.ready, c.kept, c.city)).toEqual({ path: c.path, how: c.how });
    });
  }
});

describe('a kept file', () => {
  it('is named by what it was rendered from, as the worker names it', () => {
    for (const p of FIXTURE.paths) {
      const want = p.key
        ? `clips/${p.photo}-${p.engine}-${createHash('sha1').update(p.key).digest('hex').slice(0, 12)}.mp4`
        : `clips/${p.photo}-${p.engine}.mp4`;
      expect(keptPath(p.photo, p.engine, p.key)).toBe(want);
    }
  });

  it('is another file for another length, and the same file for the same key', () => {
    const key = renderKey({
      engine: 'kenburns',
      move: 'push_in',
      duration_s: 3.5,
      photoVersion: '',
    });
    const longer = renderKey({
      engine: 'kenburns',
      move: 'push_in',
      duration_s: 5.5,
      photoVersion: '',
    });
    expect(keptPath('p1', 'kenburns', key)).not.toBe(keptPath('p1', 'kenburns', longer));
    expect(keptPath('p1', 'kenburns', key)).toBe(keptPath('p1', 'kenburns', key));
  });
});

describe('a variant', () => {
  it('is the engine, move and length of a render key, whatever the photo’s version or box', () => {
    const plain = renderKey({
      engine: 'kenburns',
      move: 'push_in',
      duration_s: 3.5,
      photoVersion: '',
    });
    const boxed = renderKey({
      engine: 'kenburns',
      move: 'push_in',
      duration_s: 3.5,
      photoVersion: '2026-12-01T00:00:00Z',
      subjectBox: [0.1, 0.2, 0.3, 0.4],
      subjectKeep: 'place',
    });
    expect(variantOfKey(plain)).toBe('kenburns|push_in|3.50');
    expect(variantOfKey(boxed)).toBe('kenburns|push_in|3.50');
    expect(variantOfKey(null)).toBeNull();
  });

  it('of a shot is the one its own render key has', () => {
    for (const [move, seconds] of [
      ['push_in', 3.5],
      [null, 4],
      ['pan_lr', 2.625],
      ['tilt_td', 3.4999],
    ] as const) {
      const key = renderKey({ engine: 'kenburns', move, duration_s: seconds, photoVersion: '' });
      expect(variantOfShot({ engine: 'kenburns', move, duration_s: seconds })).toBe(
        variantOfKey(key),
      );
    }
    expect(variantOfShot({ engine: 'kenburns' })).toBeNull();
  });
});

describe('what a film cut again today would change', () => {
  const key = (move: string, seconds: number) =>
    renderKey({ engine: 'kenburns', move, duration_s: seconds, photoVersion: '' });
  const row = (photo: string, k: string | null, engine = 'kenburns'): ClipRow => ({
    photo_id: photo,
    engine,
    storage_path: `clips/${photo}-${engine}.mp4`,
    render_key: k,
  });
  const shots: CutShot[] = [
    { photo_id: 'a', engine: 'kenburns', move: 'push_in', duration_s: 3.5 },
    { photo_id: 'b', engine: 'kenburns', move: 'push_in', duration_s: 3.5 },
    { photo_id: 'c', engine: 'kenburns', move: 'push_in', duration_s: 3.5 },
    { photo_id: 'd', engine: 'kenburns', move: 'push_in', duration_s: 3.5 },
    { photo_id: 'e', engine: 'kenburns', move: 'push_in', duration_s: 3.5, skipped: true },
  ];
  const rows = new Map<string, ClipRow[]>([
    ['a', [row('a', key('push_in', 3.5))]],
    ['b', [row('b', key('pull_back', 5.5))]],
    ['c', [row('c', key('push_in', 3.5)), row('c', null, 'seedance')]],
  ]);

  it('names the shots whose row another film has rendered, the paid clips made since, and the shots with none', () => {
    const got = driftOfCut(shots, rows, new Map(), false);
    expect(got.drifted).toEqual([
      { at: 1, photo_id: 'b', wants: 'kenburns|push_in|3.50', holds: 'kenburns|pull_back|5.50' },
    ]);
    expect(got.nowSeedance).toBe(1);
    expect(got.missing).toBe(1);
  });

  it('is nothing once the shot’s own file is kept', () => {
    const kept = new Map<string, KeptFile[]>([
      [
        'b',
        [
          {
            photo_id: 'b',
            engine: 'kenburns',
            render_key: key('push_in', 3.5),
            storage_path: keptPath('b', 'kenburns', key('push_in', 3.5)),
            made_at: '2026-12-20T00:00:00Z',
          },
        ],
      ],
    ]);
    expect(driftOfCut(shots, rows, kept, false).drifted).toEqual([]);
  });

  it('does not count a paid clip against a city film, which plays one only where its script says', () => {
    expect(driftOfCut(shots, rows, new Map(), true).nowSeedance).toBe(0);
  });
});

describe('the kept files that can go', () => {
  const photo = '11111111-2222-3333-4444-555555555555';
  const key = (move: string, seconds: number) =>
    renderKey({ engine: 'kenburns', move, duration_s: seconds, photoVersion: '' });
  const file = (k: string, made_at: string, path = keptPath(photo, 'kenburns', k)): KeptFile => ({
    photo_id: photo,
    engine: 'kenburns',
    render_key: k,
    storage_path: path,
    made_at,
  });
  const now = Date.parse('2026-12-30T00:00:00Z');
  const old = '2026-12-20T00:00:00Z';
  const mine = file(key('push_in', 3.5), old);
  const nobodys = file(key('pull_back', 5.5), old);
  const asked = new Set([
    askedOf({ photo_id: photo, engine: 'kenburns', move: 'push_in', duration_s: 3.5 }) ?? '',
  ]);

  it('is one no cut asks for, and never one a cut plays', () => {
    expect(prunable([mine, nobodys], asked, new Set(), now)).toEqual([nobodys]);
  });

  it('is not the file a row holds now, nor one made in the last two days', () => {
    expect(prunable([nobodys], asked, new Set([nobodys.storage_path]), now)).toEqual([]);
    expect(
      prunable([file(key('pull_back', 5.5), '2026-12-29T12:00:00Z')], asked, new Set(), now),
    ).toEqual([]);
  });

  it('is a file from before files were kept by the same rule, not by its name', () => {
    const path = `clips/${photo}-kenburns.mp4`;
    const legacy = file(key('pull_back', 5.5), old, path);
    expect(prunable([legacy], asked, new Set(), now)).toEqual([legacy]);
    expect(prunable([legacy], asked, new Set([path]), now)).toEqual([]);
    expect(prunable([file(key('push_in', 3.5), old, path)], asked, new Set(), now)).toEqual([]);
  });

  it('is never a file the render worker did not make, whatever the table says', () => {
    for (const path of [
      'narration/x.wav',
      `listing-clips/${photo}-kenburns.mp4`,
      `clips/${photo}-footage.mp4`,
      `clips/${photo}-footage-0123456789ab.mp4`,
      `clips/${photo}-seedance.mp4`,
      `clips/${photo}-kenburns.mp4.bak`,
    ])
      expect(prunable([file(key('pull_back', 5.5), old, path)], asked, new Set(), now)).toEqual([]);
  });
});
