import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mapBasic } = vi.hoisted(() => ({ mapBasic: vi.fn() }));
vi.mock('@/lib/listings/search', () => ({ mapBasic }));
vi.mock('@/lib/site-health/timed', () => ({ timed: (_p: string, _m: string, f: unknown) => f }));

import { GET } from './route';

const ask = (query: string) => GET(new Request(`https://x.test/api/mobile/map/basic${query}`));

describe('GET /api/mobile/map/basic', () => {
  beforeEach(() => mapBasic.mockReset().mockResolvedValue({ communities: [] }));

  it('asks for the communities inside a view', async () => {
    const res = await ask('?minLat=33.8&maxLat=33.9&minLng=-84.3&maxLng=-84.2');
    expect(res.status).toBe(200);
    expect(mapBasic).toHaveBeenCalledWith({
      minLat: 33.8,
      maxLat: 33.9,
      minLng: -84.3,
      maxLng: -84.2,
    });
  });

  it('asks for every city and metro area without one', async () => {
    expect((await ask('')).status).toBe(200);
    expect(mapBasic).toHaveBeenCalledWith(undefined);
  });

  it('refuses half a view, and one as wide as a state', async () => {
    expect((await ask('?minLat=33.8')).status).toBe(400);
    expect((await ask('?minLat=30&maxLat=35&minLng=-85&maxLng=-84')).status).toBe(400);
    expect(mapBasic).not.toHaveBeenCalled();
  });
});
