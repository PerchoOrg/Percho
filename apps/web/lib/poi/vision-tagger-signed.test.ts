import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIGNED_REFUSAL } from './overlay-text';

const BOX = [937, 18, 989, 133];
const update = vi.fn();
let source = 'google_places';
let signed: string | null = null;

vi.mock('@/lib/ai/gemini', () => ({
  geminiGenerate: async () => ({
    ok: true,
    text: JSON.stringify({ description: 'a park at sunset', usable: true, text: [BOX], signed }),
  }),
}));
vi.mock('./stamp-mark', () => ({ hasStampMark: async () => false }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      const row =
        table === 'poi_photos'
          ? { id: 'p1', poi_id: 'poi1', source, storage_path: 'poi/a.jpg', tagged_at: null }
          : null;
      const read = { maybeSingle: async () => ({ data: row, error: null }) };
      const written = { error: null, or: () => ({ is: async () => ({ error: null }) }) };
      return {
        select: () => ({ eq: () => ({ ...read, limit: () => read }) }),
        update: (values: unknown) => ({
          eq: () => {
            update(values);
            return written;
          },
        }),
      };
    },
    storage: { from: () => ({ download: async () => ({ data: new Blob(['x']), error: null }) }) },
  }),
}));

const { tagPoiPhoto } = await import('./vision-tagger');

describe('tagPoiPhoto and a name on the picture (phase1594)', () => {
  beforeEach(() => void vi.stubEnv('GEMINI_API_KEY', 'test'));
  afterEach(() => {
    vi.unstubAllEnvs();
    update.mockClear();
  });

  it('refuses a photo somebody signed, and hands its name to nothing that paints', async () => {
    source = 'google_places';
    signed = 'Kennedy Jenkins';
    expect(await tagPoiPhoto('p1')).toEqual({ ok: true });
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      status: 'rejected',
      rejection_reason: SIGNED_REFUSAL,
      ai_tags: { signed: 'Kennedy Jenkins', text: [] },
    });
  });

  it('keeps one with other words on it, to have them taken out', async () => {
    source = 'google_places';
    signed = null;
    await tagPoiPhoto('p1');
    expect(update.mock.calls[0]?.[0]).toMatchObject({ ai_tags: { signed: null, text: [BOX] } });
    expect(update.mock.calls[0]?.[0]).not.toHaveProperty('status');
  });

  it('leaves what a person uploaded to them, its name on it', async () => {
    source = 'agent_upload';
    signed = '© VHT Studios';
    await tagPoiPhoto('p1');
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      ai_tags: { signed: '© VHT Studios', text: [] },
    });
    expect(update.mock.calls[0]?.[0]).not.toHaveProperty('status');
  });
});
