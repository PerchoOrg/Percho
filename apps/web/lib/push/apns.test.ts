import { generateKeyPairSync } from 'node:crypto';
import { type Http2Server, createServer } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apnsKeyFromEnv, createApnsSender } from './apns';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

type Seen = { path: string; headers: Record<string, unknown>; body: unknown };

describe('createApnsSender', () => {
  const seen: Seen[] = [];
  let server: Http2Server;
  let origin = '';

  beforeAll(async () => {
    // A stand-in for Apple over cleartext HTTP/2: answers by the token.
    server = createServer((req, res) => {
      let text = '';
      req.setEncoding('utf8');
      req.on('data', (c: string) => {
        text += c;
      });
      req.on('end', () => {
        seen.push({ path: req.url, headers: { ...req.headers }, body: JSON.parse(text) });
        const token = req.url.split('/').pop();
        if (token === 'dead') {
          res.writeHead(410, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ reason: 'Unregistered', timestamp: 1 }));
        } else if (token === 'bad') {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ reason: 'BadDeviceToken' }));
        } else {
          res.writeHead(200);
          res.end();
        }
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('posts the payload with the token, topic and push type, and reads gone tokens', async () => {
    const sender = createApnsSender(
      { keyId: 'ABC123DEFG', keyPem },
      { hosts: { production: origin, sandbox: origin } },
    );
    const message = { title: 'New home', body: 'In White Columns', path: '/picks/abc' };
    const ok = await sender.send({ token: 'a1b2', environment: 'production' }, message);
    const dead = await sender.send({ token: 'dead', environment: 'sandbox' }, message);
    const bad = await sender.send({ token: 'bad', environment: 'production' }, message);
    sender.close();

    expect(ok).toEqual({ token: 'a1b2', ok: true, status: 200, reason: null, gone: false });
    expect(dead).toMatchObject({ ok: false, status: 410, reason: 'Unregistered', gone: true });
    expect(bad).toMatchObject({ ok: false, status: 400, reason: 'BadDeviceToken', gone: true });

    const first = seen[0];
    expect(first?.path).toBe('/3/device/a1b2');
    expect(first?.headers['apns-topic']).toBe('co.percho.app');
    expect(first?.headers['apns-push-type']).toBe('alert');
    expect(String(first?.headers.authorization)).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(first?.body).toEqual({
      aps: { alert: { title: 'New home', body: 'In White Columns' }, sound: 'default' },
      body: { path: '/picks/abc' },
    });
  });

  it('answers status 0 when Apple cannot be reached', async () => {
    const sender = createApnsSender(
      { keyId: 'ABC123DEFG', keyPem },
      { hosts: { production: 'http://127.0.0.1:1', sandbox: 'http://127.0.0.1:1' } },
    );
    const r = await sender.send(
      { token: 'a1b2', environment: 'production' },
      { title: 't', body: 'b', path: '/picks/x' },
    );
    sender.close();
    expect(r).toMatchObject({ ok: false, status: 0, gone: false });
  });
});

describe('apnsKeyFromEnv', () => {
  it('needs a key id and the key, inline with escaped newlines', () => {
    expect(apnsKeyFromEnv({})).toBeNull();
    expect(apnsKeyFromEnv({ APNS_KEY_ID: 'K' })).toBeNull();
    expect(apnsKeyFromEnv({ APNS_KEY_ID: 'K', APNS_KEY_P8: 'a\\nb' })).toEqual({
      keyId: 'K',
      keyPem: 'a\nb',
    });
  });
});
