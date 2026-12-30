import { describe, expect, it, vi } from 'vitest';

const shareCut = vi.fn();
vi.mock('@/lib/agent-films/server', () => ({
  requireAgent: async () => ({ agent: { id: 'agent-1' } }),
  sharedFilm: async () => ({ uid: 'film-1', own: false, place: 'Windward', sub: null, trimS: 0 }),
  shareCardEnabled: async () => true,
  shareCut,
}));

const { POST } = await import('./route');

describe('POST /api/mobile/agent/share-video', () => {
  it('hands no film over as a file, to an agent with the card either (phase1536)', async () => {
    const res = await POST(
      new Request('https://www.percho.co/api/mobile/agent/share-video', {
        method: 'POST',
        body: JSON.stringify({ kind: 'community', slug: 'windward' }),
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_offered' });
    expect(shareCut).not.toHaveBeenCalled();
  });
});
