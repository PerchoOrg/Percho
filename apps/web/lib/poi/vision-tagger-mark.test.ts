import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const update = vi.fn();
const geminiGenerate = vi.fn(async () => {
  throw new Error('asked');
});
let source = 'community_site';

vi.mock('@/lib/ai/gemini', () => ({ geminiGenerate }));
vi.mock('./stamp-mark', () => ({ hasStampMark: async () => true }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      const row =
        table === 'poi_photos'
          ? { id: 'p1', poi_id: 'poi1', source, storage_path: 'poi/a.jpg', tagged_at: null }
          : null;
      const read = { maybeSingle: async () => ({ data: row, error: null }) };
      return {
        select: () => ({ eq: () => ({ ...read, limit: () => read }) }),
        update: (values: unknown) => ({
          in: async (_id: string, ids: string[]) => {
            update(values, ids);
            return { error: null };
          },
        }),
      };
    },
    storage: { from: () => ({ download: async () => ({ data: new Blob(['x']), error: null }) }) },
  }),
}));

const { tagPoiPhoto } = await import('./vision-tagger');

describe('tagPoiPhoto and the competitor’s mark (phase1570)', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    update.mockClear();
    geminiGenerate.mockClear();
  });

  it('refuses a marked photo for every film before the model is asked about it', async () => {
    source = 'community_site';
    expect(await tagPoiPhoto('p1')).toEqual({ ok: true, skipped: 'competitor_mark' });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: 'rejected' }), ['p1']);
    expect(geminiGenerate).not.toHaveBeenCalled();
  });

  it('leaves what a person uploaded to them', async () => {
    source = 'agent_upload';
    expect(await tagPoiPhoto('p1')).toMatchObject({ error: 'gemini_error' });
    expect(geminiGenerate).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
  });
});
