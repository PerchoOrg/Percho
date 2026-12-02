import { describe, expect, it } from 'vitest';
import { type GalleryLink, type GalleryPhotoRow, filmClips, galleryPhotos } from './photos';

const row = (over: Partial<GalleryPhotoRow> & { id: string }): GalleryPhotoRow => ({
  poi_id: 'pool',
  status: 'pending',
  reviewed_by: null,
  source: 'community_site',
  storage_path: `p/${over.id}.jpg`,
  content_hash: over.id,
  attribution: { source_note: 'owner shoot', file: `${over.id}.jpg` },
  width_px: 1600,
  height_px: 1200,
  bytes: 1000,
  tagged_at: '2026-12-01T00:00:00Z',
  ai_tags: { usable: true, primary_category: 'landscape', description: 'a pool' },
  ai_score: 0.9,
  enhanced_status: null,
  enhanced_meta: null,
  ...over,
});

const links: GalleryLink[] = [
  { poi_id: 'pool', intent_bucket: 'amenities', distance_m: 0, name: 'Vickery Pool' },
  { poi_id: 'park', intent_bucket: 'outdoor', distance_m: 1609.344, name: 'Fowler Park' },
];

const clips = [
  { photo_id: 'f1', poi_name: 'Pool', label_distance: '0 mi', duration_s: 3 },
  { photo_id: 'f1', poi_name: 'Pool', label_distance: '0 mi', duration_s: 3 },
  { photo_id: 'gone', poi_name: 'Pool', label_distance: '0 mi', skipped: true },
  { photo_id: 'f2', poi_name: 'Fowler Park', label_distance: '1.0 mi', duration_s: 3 },
];

describe('filmClips', () => {
  it('lists each photo once, in play order, without skipped clips', () => {
    expect(filmClips(clips).map((c) => c.photoId)).toEqual(['f1', 'f2']);
    expect(filmClips(null)).toEqual([]);
  });
});

describe('galleryPhotos', () => {
  const film = [
    row({ id: 'f1', status: 'approved' }),
    row({
      id: 'f2',
      poi_id: 'park',
      status: 'approved',
      source: 'google_places',
      attribution: { authorAttributions: [{ displayName: ' Ana B ' }] },
    }),
  ];
  const wall = (extra: GalleryPhotoRow[]) =>
    galleryPhotos({ orderedClips: clips, links, rows: [...film, ...extra] });

  it("puts the film's photos first, under the film's labels, with Google's author", () => {
    const out = wall([]);
    expect(out.map((p) => [p.id, p.name, p.distance, p.credit])).toEqual([
      ['f1', 'Pool', '0 mi', undefined],
      ['f2', 'Fowler Park', '1.0 mi', 'Ana B'],
    ]);
    expect(out[0]?.thumbUrl).toContain('/render/image/public/listing-photos/p/f1.jpg?width=480');
  });

  it('adds a hand-ingested own-place photo the film left out', () => {
    const out = wall([row({ id: 'x1' })]);
    expect(out.map((p) => p.id)).toEqual(['f1', 'f2', 'x1']);
    expect(out[2]).toMatchObject({ name: 'Vickery Pool', distance: '0 mi' });
  });

  it("adds the owner's hand approval, whatever its source", () => {
    const out = wall([
      row({ id: 'x2', poi_id: 'park', source: 'google_places', reviewed_by: 'owner' }),
    ]);
    expect(out.map((p) => p.id)).toEqual(['f1', 'f2', 'x2']);
  });

  it('leaves out what nobody chose, and what the pipeline would not use', () => {
    const out = wall([
      // Scraped by the page reader: no source note.
      row({ id: 'scraped', attribution: { source_image: 'https://hoa.example/a.jpg' } }),
      // Google's pending photo of a place nearby.
      row({ id: 'google', poi_id: 'park', source: 'google_places', attribution: null }),
      row({ id: 'rejected', status: 'rejected', reviewed_by: 'owner' }),
      row({ id: 'untagged', tagged_at: null }),
      row({ id: 'unusable', ai_tags: { usable: false } }),
      row({ id: 'map', ai_tags: { usable: true, description: 'A site plan of the lots' } }),
      row({ id: 'agent', source: 'agent_upload' }),
      row({
        id: 'listing',
        attribution: { source_note: 'FMLS listing gallery — 7040 Vickery Creek Rd' },
      }),
      row({ id: 'unlinked', poi_id: 'elsewhere' }),
      // The film's own picture again, under another row.
      row({ id: 'copy', content_hash: 'f1' }),
    ]);
    expect(out.map((p) => p.id)).toEqual(['f1', 'f2']);
  });

  it('orders the extras: own places first, then nearest', () => {
    const out = wall([
      row({ id: 'far', poi_id: 'park', reviewed_by: 'owner' }),
      row({ id: 'own' }),
    ]);
    expect(out.map((p) => p.id).slice(2)).toEqual(['own', 'far']);
  });

  it("credits a Commons file with its author and licence, and takes a city's rule for film photos", () => {
    const commons = row({
      id: 'f1',
      status: 'rejected',
      rejection_reason: 'a community said no',
      source: 'wikimedia_commons',
      attribution: { author: 'Jane Doe', licence: 'CC BY-SA 4.0' },
    });
    const input = { orderedClips: clips, links, rows: [commons] };
    expect(galleryPhotos(input)).toEqual([]);
    const out = galleryPhotos({ ...input, filmPhotoOk: () => true });
    expect(out.map((p) => [p.id, p.credit])).toEqual([['f1', 'Jane Doe · CC BY-SA 4.0']]);
  });
});
