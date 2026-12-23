import { describe, expect, it } from 'vitest';
import { mediaCount, ownPath, shownMedia, storedMedia } from './media';

const me = '0b1e7b2e-6d0f-4c58-9a51-2f3d4e5a6b7c';
const other = '1c2f8c3f-7e10-4d69-8b62-3a4e5f6b7c8d';
const file = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('ownPath', () => {
  it('is a file under the account’s own folder', () => {
    expect(ownPath(me, `u/${me}/${file}.jpg`)).toBe(true);
    expect(ownPath(me, `u/${me}/${file}.mp4`)).toBe(true);
  });
  it('is not another account’s, nor a path made to look like one', () => {
    expect(ownPath(me, `u/${other}/${file}.jpg`)).toBe(false);
    expect(ownPath(me, `u/${me}/../${other}/${file}.jpg`)).toBe(false);
    expect(ownPath(me, `u/${me}/${file}.exe`)).toBe(false);
    expect(ownPath(me, `agents/${me}/${file}.jpg`)).toBe(false);
  });
});

describe('what a message holds', () => {
  const held = [
    { path: `u/${me}/${file}.jpg`, kind: 'photo', w: 3024, h: 4032, s: null },
    { path: `u/${me}/${file}.mp4`, kind: 'video', w: 1280, h: 720, s: 42.4 },
    { path: 'https://example.com/x.jpg', kind: 'photo', w: 1, h: 1, s: null },
    { path: `u/${me}/${file}.jpg`, kind: 'audio' },
    'nothing',
  ];

  it('is read safely: what is not a file of ours is left out', () => {
    expect(storedMedia(held).map((m) => m.kind)).toEqual(['photo', 'video']);
    expect(storedMedia(null)).toEqual([]);
    expect(storedMedia({ path: 'x' })).toEqual([]);
  });

  it('is shown at the server’s own address for each file', () => {
    expect(shownMedia('https://www.percho.co', held)).toEqual([
      {
        kind: 'photo',
        url: `https://www.percho.co/api/mobile/messages/media/u/${me}/${file}.jpg`,
        width: 3024,
        height: 4032,
        seconds: null,
      },
      {
        kind: 'video',
        url: `https://www.percho.co/api/mobile/messages/media/u/${me}/${file}.mp4`,
        width: 1280,
        height: 720,
        seconds: 42.4,
      },
    ]);
  });

  it('is counted for a row’s line', () => {
    expect(mediaCount(held)).toEqual({ photos: 1, videos: 1 });
    expect(mediaCount([])).toBeNull();
  });
});
