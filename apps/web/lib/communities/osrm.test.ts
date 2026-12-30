import { afterEach, describe, expect, it, vi } from 'vitest';
import { driveTable } from './osrm';

const table = { durations: [[0, 432]], distances: [[0, 6600]] };
const refused = () =>
  Promise.reject(
    Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }),
  );
const answers = (...replies: Array<() => Promise<Response>>) => {
  const fetch = vi.fn();
  for (const reply of replies) fetch.mockImplementationOnce(reply);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const reply =
  (status: number, body: unknown = {}) =>
  async () =>
    new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe('the drive between points', () => {
  it('is asked for again when nothing gets through, waiting longer each time', async () => {
    const fetch = answers(refused, reply(503), reply(200, table));
    const waited: number[] = [];
    await expect(
      driveTable('-84.2,34;-84.3,34.1?sources=0', async (s) => void waited.push(s)),
    ).resolves.toEqual(table);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(waited).toEqual([5, 15]);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://router.project-osrm.org/table/v1/driving/-84.2,34;-84.3,34.1?sources=0',
    );
  });

  it('says why when it never gets through', async () => {
    const fetch = answers(refused, refused, refused, refused, refused);
    await expect(driveTable('x', async () => {})).rejects.toThrow(
      'OSRM fetch failed (UND_ERR_CONNECT_TIMEOUT)',
    );
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('is not asked twice for what it cannot read', async () => {
    const fetch = answers(reply(400));
    await expect(driveTable('x', async () => {})).rejects.toThrow('OSRM 400');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
