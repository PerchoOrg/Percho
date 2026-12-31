import { describe, expect, it } from 'vitest';
import { oneCopyPerPicture } from './shots';

const WP = 'https://twinlakesgeorgia.com/wp-content/uploads';
const row = (
  id: string,
  file: string | null,
  width: number,
  height: number,
  extra: {
    status?: string;
    rejection_reason?: string;
    reviewed_by?: string;
    content_hash?: string;
  } = {},
) => ({
  id,
  status: extra.status ?? 'approved',
  rejection_reason: extra.rejection_reason ?? null,
  reviewed_by: extra.reviewed_by ?? null,
  content_hash: extra.content_hash ?? id,
  attribution: file ? { source_image: `${WP}/${file}` } : null,
  width_px: width,
  height_px: height,
});

describe('oneCopyPerPicture', () => {
  it("keeps the largest of a site's sizes of one picture", () => {
    const { kept, copies } = oneCopyPerPicture([
      row('sm', '2020/09/twinlakes-001-sm.jpg', 700, 467),
      row('big', '2020/09/twinlakes-001.png', 1400, 933),
      row('mid', '2020/09/twinlakes-001-900x600.png', 900, 600),
    ]);
    expect(kept.map((r) => r.id)).toEqual(['big']);
    expect(copies.map((r) => r.id).sort()).toEqual(['mid', 'sm']);
  });

  it("lets a rejected largest copy speak for the picture — the approved thumbnails don't sneak in", () => {
    const { kept } = oneCopyPerPicture([
      row('thumb', 'twinlakes-001-768x512.png', 768, 512),
      row('big', 'twinlakes-001.png', 1400, 933, { status: 'rejected' }),
    ]);
    expect(kept.map((r) => [r.id, r.status])).toEqual([['big', 'rejected']]);
  });

  // phase1580 — refused for the name it was filed under, not for the picture.
  const misfiled = {
    status: 'rejected',
    rejection_reason: 'board: Not this place — it is Milton High; marked by the reviewer',
  };

  it('offers a picture under its own place when a copy was refused as not of another', () => {
    const { kept, copies } = oneCopyPerPicture([
      {
        ...row('at-northwestern', null, 1600, 1200, { ...misfiled, content_hash: 'h' }),
        poi_id: 'a',
      },
      { ...row('at-milton', null, 1600, 1200, { content_hash: 'h' }), poi_id: 'b' },
    ]);
    expect(kept.map((r) => r.id)).toEqual(['at-northwestern', 'at-milton']);
    expect(copies).toEqual([]);
  });

  it('keeps out the other sizes of it filed under the same wrong name', () => {
    const { kept, copies } = oneCopyPerPicture([
      {
        ...row('big', 'portico.jpg', 1600, 1200, misfiled),
        poi_id: 'a',
        dhash: 'ffff0000ffff0000',
      },
      { ...row('small', 'portico-800x600.jpg', 800, 600), poi_id: 'a' },
      { ...row('again', null, 1200, 900), poi_id: 'a', dhash: 'ffff0000ffff0001' },
      { ...row('own-name', null, 1200, 900), poi_id: 'b', dhash: 'ffff0000ffff0001' },
    ]);
    expect(kept.map((r) => r.id)).toEqual(['big', 'own-name']);
    expect(copies.map((r) => r.id)).toEqual(['small', 'again']);
  });

  it("holds for all of a community's own listings, which are one name", () => {
    const rows = [
      { ...row('site', null, 1600, 1200, { ...misfiled, content_hash: 'h' }), poi_id: 'own-1' },
      { ...row('google', null, 1600, 1200, { content_hash: 'h' }), poi_id: 'own-2' },
    ];
    const own = (r: { poi_id: string }) => r.poi_id.startsWith('own');
    expect(oneCopyPerPicture(rows, (a, b) => own(a) && own(b)).copies.map((r) => r.id)).toEqual([
      'google',
    ]);
  });

  it('keeps a picture out everywhere when it was the picture that was refused', () => {
    const { kept } = oneCopyPerPicture([
      {
        ...row('blurry', null, 1600, 1200, {
          status: 'rejected',
          rejection_reason: 'board: Blurry',
          content_hash: 'h',
        }),
        poi_id: 'a',
      },
      { ...row('copy', null, 1600, 1200, { content_hash: 'h' }), poi_id: 'b' },
    ]);
    expect(kept.map((r) => r.id)).toEqual(['blurry']);
  });

  it("prefers the owner's own approval over a larger copy", () => {
    const { kept } = oneCopyPerPicture([
      row('big', 'pool.jpg', 2048, 1365, { status: 'pending' }),
      row('mine', 'pool-1536x1024.jpg', 1536, 1024, { reviewed_by: 'owner' }),
    ]);
    expect(kept.map((r) => r.id)).toEqual(['mine']);
  });

  it('drops a copy by its picture fingerprint — other bytes, another place — and keeps different pictures', () => {
    const { kept, copies } = oneCopyPerPicture([
      { ...row('google', null, 1200, 900), poi_id: 'a', dhash: 'ffff0000ffff0000' },
      { ...row('site', null, 1600, 1200), poi_id: 'b', dhash: 'ffff0000ffff0003' },
      { ...row('other', null, 1600, 1200), poi_id: 'b', dhash: '0000000000000fff' },
      { ...row('unprinted', null, 800, 600), poi_id: 'b', dhash: null },
    ]);
    expect(kept.map((r) => r.id)).toEqual(['site', 'other', 'unprinted']);
    expect(copies.map((r) => r.id)).toEqual(['google']);
  });
  it('drops the same bytes on two places, with or without a source URL', () => {
    const { kept } = oneCopyPerPicture([
      row('a', null, 1200, 800, { content_hash: 'h' }),
      row('b', null, 1200, 800, { content_hash: 'h' }),
    ]);
    expect(kept).toHaveLength(1);
  });

  it('keeps different pictures, and a crop of one picture to another shape', () => {
    const { kept } = oneCopyPerPicture([
      row('1', 'twinlakes-001.png', 1400, 933),
      row('2', 'twinlakes-002.png', 1400, 933),
      row('other-folder', '2021/07/twinlakes-001.png', 1400, 933),
      row('sq', 'twinlakes-001-150x150.png', 600, 600),
      row('places', null, 1200, 800),
    ]);
    expect(kept.map((r) => r.id)).toEqual(['1', '2', 'other-folder', 'sq', 'places']);
  });

  it('keeps one of a Places photo fetched twice, and both of two different photos', () => {
    const places = (
      id: string,
      bytes: number,
      author = 'https://maps.google.com/maps/contrib/1',
    ) => ({
      ...row(id, null, 4800, 3200),
      poi_id: 'halcyon',
      source: 'google_places',
      bytes,
      attribution: { authorAttributions: [{ uri: author }] },
    });
    const { kept, copies } = oneCopyPerPicture([
      places('august', 1029014),
      places('november', 1026799),
      places('another-shot', 1431302),
      places('someone-else', 1029014, 'https://maps.google.com/maps/contrib/2'),
    ]);
    expect(kept.map((r) => r.id)).toEqual(['august', 'another-shot', 'someone-else']);
    expect(copies.map((r) => r.id)).toEqual(['november']);
  });
});
