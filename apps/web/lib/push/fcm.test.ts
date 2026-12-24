import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOKEN_MARGIN_MS, createFcmSender, fcmAccountFromEnv, fcmFromEnv } from './fcm';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

const file = {
  type: 'service_account',
  project_id: 'percho-test',
  private_key_id: '0123abcd',
  private_key: keyPem,
  client_email: 'firebase-adminsdk-abc12@percho-test.iam.gserviceaccount.com',
  token_uri: 'https://oauth2.googleapis.com/token',
};
const encode = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64');
const account = {
  projectId: file.project_id,
  clientEmail: file.client_email,
  keyPem,
  keyId: file.private_key_id,
};

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://fcm.googleapis.com/v1/projects/percho-test/messages:send';
const message = { title: 'New home', body: 'In White Columns', path: '/picks/abc' };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Call = { url: string; init: RequestInit };

/**
 * A stand-in for Google: gives access tokens `access-1`, `access-2`… at the
 * token URL, and answers a send by the device token.
 */
function google(opts: { token?: () => Response; send?: (deviceToken: string) => Response } = {}) {
  const calls: Call[] = [];
  let given = 0;
  const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    if (url === TOKEN_URL) {
      if (opts.token) return opts.token();
      given += 1;
      return json(200, { access_token: `access-${given}`, expires_in: 3600, token_type: 'Bearer' });
    }
    const sent = JSON.parse(String(init?.body)) as { message: { token: string } };
    return opts.send
      ? opts.send(sent.message.token)
      : json(200, { name: 'projects/percho-test/messages/0:1' });
  });
  return {
    request,
    tokenCalls: () => calls.filter((c) => c.url === TOKEN_URL),
    sendCalls: () => calls.filter((c) => c.url === SEND_URL),
    calls,
  };
}

const auth = (c: Call | undefined) =>
  (c?.init.headers as Record<string, string> | undefined)?.authorization;

describe('fcmAccountFromEnv', () => {
  it('is null without the variable', () => {
    expect(fcmAccountFromEnv({})).toBeNull();
    expect(fcmAccountFromEnv({ FCM_SERVICE_ACCOUNT: '  ' })).toBeNull();
  });

  it('reads the service account’s JSON from base64', () => {
    expect(fcmAccountFromEnv({ FCM_SERVICE_ACCOUNT: encode(file) })).toEqual(account);
    const { private_key_id: _, ...withoutId } = file;
    expect(fcmAccountFromEnv({ FCM_SERVICE_ACCOUNT: encode(withoutId) })?.keyId).toBeNull();
  });

  it('is null for what is not one', () => {
    for (const value of [
      'not base64 at all {}',
      encode('a string'),
      encode({ ...file, project_id: undefined }),
      encode({ ...file, client_email: '' }),
      encode({ ...file, private_key: undefined }),
      encode({ ...file, private_key: 'not a key' }),
      // The JSON itself, not encoded.
      JSON.stringify(file),
    ]) {
      expect(fcmAccountFromEnv({ FCM_SERVICE_ACCOUNT: value })).toBeNull();
    }
  });
});

describe('createFcmSender', () => {
  it('exchanges a signed JWT for an access token and posts the message with it', async () => {
    const g = google();
    const sender = createFcmSender(account, { fetch: g.request, now: () => 1_765_000_000_000 });
    const r = await sender.send('device-1', message);

    expect(r).toEqual({ token: 'device-1', ok: true, status: 200, reason: null, gone: false });

    const [asked] = g.tokenCalls();
    expect(asked?.init.method).toBe('POST');
    const form = new URLSearchParams(String(asked?.init.body));
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [h, c, s] = (form.get('assertion') ?? '').split('.');
    expect(JSON.parse(Buffer.from(c ?? '', 'base64url').toString('utf8'))).toEqual({
      iss: file.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: TOKEN_URL,
      iat: 1_765_000_000,
      exp: 1_765_003_600,
    });
    expect(
      verify('sha256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s ?? '', 'base64url')),
    ).toBe(true);

    const [sent] = g.sendCalls();
    expect(sent?.init.method).toBe('POST');
    expect(auth(sent)).toBe('Bearer access-1');
    expect(JSON.parse(String(sent?.init.body))).toEqual({
      message: {
        token: 'device-1',
        data: {
          title: 'New home',
          message: 'In White Columns',
          channelId: 'default',
          path: '/picks/abc',
        },
        android: { priority: 'high' },
      },
    });
  });

  it('keeps the access token until shortly before it ends', async () => {
    const g = google();
    let t = 1_765_000_000_000;
    const sender = createFcmSender(account, { fetch: g.request, now: () => t });

    await sender.send('device-1', message);
    await sender.send('device-2', message);
    t += 3600_000 - TOKEN_MARGIN_MS - 1;
    await sender.send('device-3', message);
    expect(g.tokenCalls()).toHaveLength(1);
    expect(g.sendCalls().map(auth)).toEqual([
      'Bearer access-1',
      'Bearer access-1',
      'Bearer access-1',
    ]);

    t += 1;
    await sender.send('device-4', message);
    expect(g.tokenCalls()).toHaveLength(2);
    expect(auth(g.sendCalls()[3])).toBe('Bearer access-2');
  });

  it('asks once for sends that start together', async () => {
    const g = google();
    const sender = createFcmSender(account, { fetch: g.request });
    const outcomes = await Promise.all(
      ['device-1', 'device-2', 'device-3'].map((d) => sender.send(d, message)),
    );
    expect(outcomes.every((o) => o.ok)).toBe(true);
    expect(g.tokenCalls()).toHaveLength(1);
    expect(g.sendCalls()).toHaveLength(3);
  });

  it('asks for another access token after Google refuses the one it has', async () => {
    let refuse = true;
    const g = google({
      send: () => {
        if (!refuse) return json(200, { name: 'x' });
        refuse = false;
        return json(401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
      },
    });
    const sender = createFcmSender(account, { fetch: g.request });
    expect(await sender.send('device-1', message)).toEqual({
      token: 'device-1',
      ok: false,
      status: 401,
      reason: 'UNAUTHENTICATED',
      gone: false,
    });
    expect((await sender.send('device-1', message)).ok).toBe(true);
    expect(g.tokenCalls()).toHaveLength(2);
    expect(auth(g.sendCalls()[1])).toBe('Bearer access-2');
  });

  it('reads a dead token from Google’s answer, and only a dead token', async () => {
    const g = google({
      send: (deviceToken) => {
        if (deviceToken === 'dead') {
          return json(404, {
            error: {
              code: 404,
              message: 'Requested entity was not found.',
              status: 'NOT_FOUND',
              details: [
                {
                  '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
                  errorCode: 'UNREGISTERED',
                },
              ],
            },
          });
        }
        if (deviceToken === 'bad') {
          return json(400, {
            error: {
              code: 400,
              message: 'The registration token is not a valid FCM registration token',
              status: 'INVALID_ARGUMENT',
              details: [
                {
                  '@type': 'type.googleapis.com/google.rpc.BadRequest',
                  fieldViolations: [{ field: 'message.token' }],
                },
              ],
            },
          });
        }
        if (deviceToken === 'malformed-message') {
          return json(400, {
            error: {
              code: 400,
              message: 'Invalid JSON payload received.',
              status: 'INVALID_ARGUMENT',
            },
          });
        }
        if (deviceToken === 'busy') {
          return json(429, {
            error: {
              code: 429,
              status: 'RESOURCE_EXHAUSTED',
              details: [{ errorCode: 'QUOTA_EXCEEDED' }],
            },
          });
        }
        return new Response('Bad Gateway', { status: 502 });
      },
    });
    const sender = createFcmSender(account, { fetch: g.request });

    expect(await sender.send('dead', message)).toMatchObject({
      ok: false,
      status: 404,
      reason: 'UNREGISTERED',
      gone: true,
    });
    expect(await sender.send('bad', message)).toMatchObject({
      ok: false,
      status: 400,
      reason: 'INVALID_ARGUMENT',
      gone: true,
    });
    expect(await sender.send('malformed-message', message)).toMatchObject({
      ok: false,
      status: 400,
      reason: 'INVALID_ARGUMENT',
      gone: false,
    });
    expect(await sender.send('busy', message)).toMatchObject({
      ok: false,
      status: 429,
      reason: 'QUOTA_EXCEEDED',
      gone: false,
    });
    expect(await sender.send('other', message)).toEqual({
      token: 'other',
      ok: false,
      status: 502,
      reason: null,
      gone: false,
    });
  });

  it('sends nothing when Google gives no access token, and says only its code word', async () => {
    const g = google({
      token: () =>
        json(400, { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' }),
    });
    const sender = createFcmSender(account, { fetch: g.request });
    expect(await sender.send('device-1', message)).toEqual({
      token: 'device-1',
      ok: false,
      status: 0,
      reason: 'google token 400 invalid_grant',
      gone: false,
    });
    expect(g.sendCalls()).toHaveLength(0);
    // Not held against the next send.
    await sender.send('device-1', message);
    expect(g.tokenCalls()).toHaveLength(2);
  });

  it('answers status 0 when Google cannot be reached', async () => {
    const request = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const sender = createFcmSender(account, { fetch: request });
    expect(await sender.send('device-1', message)).toEqual({
      token: 'device-1',
      ok: false,
      status: 0,
      reason: 'fetch failed',
      gone: false,
    });
  });
});

describe('fcmFromEnv', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is null and silent without the variable', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(fcmFromEnv({})).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('is null for a value that is not a service account, said once and without the value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const value = encode({ ...file, private_key: 'not a key' });
    expect(fcmFromEnv({ FCM_SERVICE_ACCOUNT: value })).toBeNull();
    expect(fcmFromEnv({ FCM_SERVICE_ACCOUNT: value })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(value);
  });

  it('gives the one sender for the process, so its access token is kept', () => {
    const env = { FCM_SERVICE_ACCOUNT: encode(file) };
    const sender = fcmFromEnv(env);
    expect(sender).not.toBeNull();
    expect(fcmFromEnv(env)).toBe(sender);
  });
});
