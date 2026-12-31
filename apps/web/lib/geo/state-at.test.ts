import { afterEach, describe, expect, it, vi } from 'vitest';
import { stateAt } from './state-at';

const answers = (body: unknown, ok = true) => {
  const asked = vi.fn(async (_url: string) => ({
    ok,
    status: ok ? 200 : 503,
    json: async () => body,
  }));
  vi.stubGlobal('fetch', asked);
  return asked;
};

afterEach(() => vi.unstubAllGlobals());

describe('stateAt', () => {
  it('knows metro Atlanta without asking', async () => {
    const asked = answers({});
    expect(await stateAt(34.05, -84.26)).toBe('GA');
    expect(asked).not.toHaveBeenCalled();
  });

  it('asks the Census Bureau of anywhere else, longitude first', async () => {
    const asked = answers({ features: [{ attributes: { STUSAB: 'TX' } }] });
    expect(await stateAt(33.23, -96.79)).toBe('TX');
    expect(new URL(asked.mock.calls[0]?.[0] ?? '').searchParams.get('geometry')).toBe(
      '-96.79,33.23',
    );
  });

  it('is null at sea, and throws when it is not told', async () => {
    answers({ features: [] });
    expect(await stateAt(30, -60)).toBeNull();
    answers({ error: { message: 'busy' } });
    await expect(stateAt(30, -90)).rejects.toThrow('busy');
    answers({}, false);
    await expect(stateAt(30, -90)).rejects.toThrow('503');
  });
});
