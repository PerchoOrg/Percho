import { beforeEach, describe, expect, it, vi } from 'vitest';

/** What the route wrote, and the table's answer to it. */
const inserted: Array<Record<string, unknown>> = [];
let insertError: { code: string } | null = null;

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: () => ({
      // The day's count for this install: none yet.
      select: () => ({ eq: () => ({ gte: async () => ({ count: 0 }) }) }),
      insert: async (row: Record<string, unknown>) => {
        inserted.push(row);
        return { error: insertError };
      },
    }),
    storage: {
      from: () => ({
        createSignedUploadUrl: async (path: string) => ({
          data: { signedUrl: `https://storage.test/${path}` },
          error: null,
        }),
      }),
    },
  }),
}));
vi.mock('@/lib/agent-films/server', () => ({ mobileUser: async () => null }));

const { POST } = await import('./route');

const AREA = '24d2ef20-acae-4531-8be6-f614e2b2a07d';
const CITY = '0b1e636e-5ea6-4a59-9d36-12f2c32eb7aa';

/** Each message from its own install: the per-minute cap is by install. */
const send = (body: Record<string, unknown>) =>
  POST(
    new Request('https://www.percho.co/api/mobile/feedback', {
      method: 'POST',
      body: JSON.stringify({
        installId: crypto.randomUUID(),
        kind: 'problem',
        body: 'The commute figure looks old',
        ...body,
      }),
    }),
  );

beforeEach(() => {
  inserted.length = 0;
  insertError = null;
});

describe('POST /api/mobile/feedback', () => {
  it("files a message from an area's page under the area", async () => {
    const res = await send({ screen: 'area', areaId: AREA, screenshots: [{ mime: 'image/png' }] });
    expect(res.status).toBe(200);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      screen: 'area',
      metro_area_id: AREA,
      community_id: null,
      city_id: null,
      user_id: null,
    });
    const answer = (await res.json()) as { id: string; uploads: Array<{ url: string }> };
    expect(answer.uploads).toHaveLength(1);
    expect(answer.uploads[0]?.url).toContain(`feedback/${answer.id}/1.png`);
  });

  it("leaves the area's column out of a message from anywhere else", async () => {
    const res = await send({ screen: 'city', cityId: CITY });
    expect(res.status).toBe(200);
    expect(inserted[0]).toMatchObject({ screen: 'city', city_id: CITY });
    expect(inserted[0]).not.toHaveProperty('metro_area_id');
  });

  it('refuses two places at once, and an area that is not an id', async () => {
    expect((await send({ screen: 'area', areaId: AREA, cityId: CITY })).status).toBe(400);
    expect((await send({ screen: 'area', areaId: 'greater-atlanta-ga' })).status).toBe(400);
    expect(inserted).toHaveLength(0);
  });

  it('says so when the message could not be saved', async () => {
    insertError = { code: '23503' };
    const res = await send({ screen: 'area', areaId: AREA });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'save_failed' });
  });
});
