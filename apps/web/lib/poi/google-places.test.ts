import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchPhotoBinary } from './google-places';

const answers = (...statuses: number[]) => {
  const fetchMock = vi.fn(async () => {
    const status = statuses.length > 1 ? statuses.shift() : statuses[0];
    return new Response('body', { status, headers: { 'content-type': 'image/png' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('GOOGLE_PLACES_API_KEY', 'test');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('fetchPhotoBinary', () => {
  it("asks again past Google's limit a minute, until it is given the photo", async () => {
    const fetchMock = answers(429, 429, 200);
    const got = fetchPhotoBinary('places/a/photos/b');
    await vi.runAllTimersAsync();
    expect((await got).contentType).toBe('image/png');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('says so when the refusal outlasts a minute, and does not wait on any other', async () => {
    const refused = answers(429);
    const after = expect(fetchPhotoBinary('places/a/photos/b')).rejects.toThrow('429');
    await vi.runAllTimersAsync();
    await after;
    expect(refused).toHaveBeenCalledTimes(5);

    const forbidden = answers(403);
    await expect(fetchPhotoBinary('places/a/photos/b')).rejects.toThrow('403');
    expect(forbidden).toHaveBeenCalledTimes(1);
  });
});
