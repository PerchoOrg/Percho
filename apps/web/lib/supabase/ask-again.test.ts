import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_AGAIN_MS, askAgain } from './ask-again';

const READ = 'https://x.supabase.co/rest/v1/cities?email=eq.a@b.co';
const never = () => new Promise<Response>(() => {});
const after = (ms: number, body: string) =>
  new Promise<Response>((resolve) => setTimeout(() => resolve(new Response(body)), ms));

describe('askAgain', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  beforeEach(() => {
    vi.useFakeTimers();
    warn.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('asks once when the answer comes in time', async () => {
    const ask = vi.fn(() => after(100, 'one'));
    const got = askAgain(ask)(READ, { headers: { apikey: 'k' } });
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 2);
    expect(await (await got).text()).toBe('one');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('asks a second time when the first is never answered', async () => {
    const ask = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockImplementationOnce(never)
      .mockImplementationOnce(() => after(100, 'two'));
    const got = askAgain(ask)(new URL(READ), { headers: { apikey: 'k' }, cache: 'no-store' });
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS + 100);
    expect(await (await got).text()).toBe('two');
    const second = ask.mock.calls[1]?.[1];
    expect(second?.cache).toBe('no-store');
    expect(new Headers(second?.headers).get('apikey')).toBe('k');
    expect(new Headers(second?.headers).get('x-ask')).toBe('2');
    // The log names the table and not what was asked of it.
    expect(warn.mock.calls[0]?.[0]).toContain('/rest/v1/cities');
    expect(warn.mock.calls[0]?.[0]).not.toContain('a@b.co');
  });

  it('takes a slow first answer when it is the first to come', async () => {
    const ask = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockImplementationOnce(() => after(ASK_AGAIN_MS + 500, 'slow'))
      .mockImplementationOnce(never);
    const got = askAgain(ask)(READ);
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS + 500);
    expect(await (await got).text()).toBe('slow');
  });

  it('passes on an error of the first at once, and of both', async () => {
    const down = askAgain(() => Promise.reject(new Error('down')))(READ);
    await expect(down).rejects.toThrow('down');

    const late = (ms: number, message: string) =>
      new Promise<Response>((_, reject) => setTimeout(() => reject(new Error(message)), ms));
    const ask = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockImplementationOnce(() => late(ASK_AGAIN_MS + 500, 'first'))
      .mockImplementationOnce(() => late(100, 'second'));
    const both = expect(askAgain(ask)(READ)).rejects.toThrow('first');
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS + 500);
    await both;
  });

  it.each([
    ['a write', READ, 'POST'],
    ['a change', READ, 'PATCH'],
    ['a deletion', READ, 'DELETE'],
    ['a file', 'https://x.supabase.co/storage/v1/object/a.jpg', 'GET'],
    ['a sign-in', 'https://x.supabase.co/auth/v1/user', 'GET'],
  ])('never asks twice for %s', async (_, url, method) => {
    const ask = vi.fn(() => after(ASK_AGAIN_MS * 3, 'done'));
    const got = askAgain(ask)(url, { method });
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3);
    expect(await (await got).text()).toBe('done');
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
