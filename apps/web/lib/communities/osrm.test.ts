import { afterEach, describe, expect, it, vi } from 'vitest';
import { driveTable, drivesTo } from './osrm';

const table = { durations: [[0, 432]], distances: [[0, 6600]] };
const refused = () =>
  Promise.reject(
    Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }),
  );
/** The Mac's own server, asked first. */
const notRunning = refused;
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
    const fetch = answers(notRunning, refused, reply(503), reply(200, table));
    const waited: number[] = [];
    await expect(
      driveTable('-84.2,34;-84.3,34.1?sources=0', async (s) => void waited.push(s)),
    ).resolves.toEqual(table);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(waited).toEqual([5, 15]);
    expect(String(fetch.mock.calls[1]?.[0])).toBe(
      'https://router.project-osrm.org/table/v1/driving/-84.2,34;-84.3,34.1?sources=0',
    );
  });

  it('says why when it never gets through', async () => {
    const fetch = answers(notRunning, refused, refused, refused, refused, refused);
    await expect(driveTable('x', async () => {})).rejects.toThrow(
      'OSRM fetch failed (UND_ERR_CONNECT_TIMEOUT)',
    );
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it('is not asked twice for what it cannot read', async () => {
    const fetch = answers(notRunning, reply(400));
    await expect(driveTable('x', async () => {})).rejects.toThrow('OSRM 400');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is the Mac's own server's where that is running", async () => {
    const fetch = answers(reply(200, table));
    await expect(driveTable('x')).resolves.toEqual(table);
    expect(String(fetch.mock.calls[0]?.[0])).toBe('http://127.0.0.1:5055/table/v1/driving/x');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('the drives from a place', () => {
  it('are whole minutes and miles, and nothing where no road goes', async () => {
    answers(reply(200, { durations: [[0, 2461, null]], distances: [[0, 53_000, null]] }));
    const at = { lat: 34, lng: -84 };
    await expect(drivesTo(at, [at, at])).resolves.toEqual([{ minutes: 41, miles: 33 }, null]);
  });
});
