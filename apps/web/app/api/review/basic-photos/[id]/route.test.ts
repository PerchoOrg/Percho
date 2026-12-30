import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireReviewer, changeBasicPhoto } = vi.hoisted(() => ({
  requireReviewer: vi.fn(),
  changeBasicPhoto: vi.fn(),
}));
vi.mock('@/lib/auth/require-reviewer', () => ({ requireReviewer }));
vi.mock('@/lib/review/basic-cards', () => ({ changeBasicPhoto }));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => 'service' }));

import { POST } from './route';

const ID = '4a9f3c1e-0b7d-4f7e-9a53-1c2d3e4f5a6b';
const post = (body: unknown, id = ID) =>
  POST(new Request('https://x.test', { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

describe('POST /api/review/basic-photos/<id>', () => {
  beforeEach(() => {
    requireReviewer.mockReset().mockResolvedValue({ user_id: 'me' });
    changeBasicPhoto.mockReset().mockResolvedValue({ cover: ID });
  });

  it('makes a photograph the cover, and says which one is', async () => {
    const res = await post({ cover: true });
    expect(changeBasicPhoto).toHaveBeenCalledWith('service', ID, { cover: true }, 'me');
    expect(await res.json()).toEqual({ ok: true, cover: ID });
  });

  it('takes one off, and says which one is the cover now', async () => {
    changeBasicPhoto.mockResolvedValue({ cover: null });
    const res = await post({ out: true });
    expect(changeBasicPhoto).toHaveBeenCalledWith('service', ID, { out: true }, 'me');
    expect(await res.json()).toEqual({ ok: true, cover: null });
  });

  it('writes nothing for someone who is no reviewer, or for a body it does not know', async () => {
    requireReviewer.mockResolvedValueOnce(null);
    expect((await post({ cover: true })).status).toBe(403);
    expect((await post({ cover: false })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post({ out: true }, 'x')).status).toBe(400);
    expect(changeBasicPhoto).not.toHaveBeenCalled();
  });

  it('says so when there is no such photograph', async () => {
    changeBasicPhoto.mockResolvedValue(null);
    expect((await post({ cover: true })).status).toBe(404);
  });
});
