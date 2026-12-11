/**
 * Pushes to iPhones, straight to Apple (phaseXXX). Owner, 2026-12-10:
 * 「watch for new home 可以有app提示」 — the new homes a Community Picks list
 * finds come to the phone, not only by email.
 *
 * HTTP/2 to `api.push.apple.com` (store and TestFlight builds) or
 * `api.sandbox.push.apple.com` (builds signed for development), one
 * connection per environment kept open for the run, authenticated by the
 * provider token in `apns-token.ts`. No Expo push service: the app registers
 * its native device token with `/api/mobile/push-device`.
 *
 * The key is `APNS_KEY_ID` plus the .p8's text in `APNS_KEY_P8` (newlines as
 * `\n`) or its file in `APNS_KEY_PATH`. Without one, `apnsFromEnv()` says so
 * once and answers null: callers then send nothing.
 *
 * Plain Node (no `@/` imports), so `scripts/admin/` can run it under tsx.
 */
import { readFileSync } from 'node:fs';
import { type ClientHttp2Session, connect } from 'node:http2';
import { APNS_TEAM_ID, APNS_TOPIC, TOKEN_LIFE_MS, apnsJwt } from './apns-token';
import { type ApnsEnvironment, type PushMessage, apnsPayload, isGone } from './payload';

export const APNS_HOSTS: Record<ApnsEnvironment, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};

const SEND_TIMEOUT_MS = 15_000;

export interface ApnsKey {
  keyId: string;
  keyPem: string;
}

export interface PushDevice {
  token: string;
  environment: ApnsEnvironment;
}

export interface PushOutcome {
  token: string;
  ok: boolean;
  /** Apple's HTTP status; 0 when the request never got an answer. */
  status: number;
  reason: string | null;
  /** The token is dead: delete its row. */
  gone: boolean;
}

export interface ApnsSender {
  send(device: PushDevice, message: PushMessage): Promise<PushOutcome>;
  close(): void;
}

/** The key from the environment, or null when none is set up. */
export function apnsKeyFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ApnsKey | null {
  const keyId = env.APNS_KEY_ID?.trim();
  if (!keyId) return null;
  const inline = env.APNS_KEY_P8?.trim();
  if (inline) return { keyId, keyPem: inline.replace(/\\n/g, '\n') };
  const path = env.APNS_KEY_PATH?.trim();
  if (path) return { keyId, keyPem: readFileSync(path, 'utf8') };
  return null;
}

export function createApnsSender(
  key: ApnsKey,
  opts: { hosts?: Record<ApnsEnvironment, string>; now?: () => number } = {},
): ApnsSender {
  const hosts = opts.hosts ?? APNS_HOSTS;
  const now = opts.now ?? Date.now;
  const sessions = new Map<ApnsEnvironment, ClientHttp2Session>();
  let token: { jwt: string; at: number } | null = null;

  const bearer = () => {
    const t = now();
    if (!token || t - token.at > TOKEN_LIFE_MS) {
      token = {
        jwt: apnsJwt({ keyId: key.keyId, teamId: APNS_TEAM_ID, keyPem: key.keyPem, nowMs: t }),
        at: t,
      };
    }
    return token.jwt;
  };

  const session = (environment: ApnsEnvironment) => {
    const open = sessions.get(environment);
    if (open && !open.closed && !open.destroyed) return open;
    const s = connect(hosts[environment]);
    // A dropped connection is opened again on the next send.
    s.on('error', () => sessions.delete(environment));
    s.on('close', () => sessions.delete(environment));
    sessions.set(environment, s);
    return s;
  };

  const send = (device: PushDevice, message: PushMessage) =>
    new Promise<PushOutcome>((resolve) => {
      const done = (status: number, reason: string | null) =>
        resolve({
          token: device.token,
          ok: status === 200,
          status,
          reason,
          gone: isGone(status, reason),
        });
      let req: ReturnType<ClientHttp2Session['request']>;
      try {
        req = session(device.environment).request({
          ':method': 'POST',
          ':path': `/3/device/${device.token}`,
          authorization: `bearer ${bearer()}`,
          'apns-topic': APNS_TOPIC,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'content-type': 'application/json',
        });
      } catch (err) {
        done(0, err instanceof Error ? err.message : 'request failed');
        return;
      }
      let status = 0;
      let text = '';
      req.setEncoding('utf8');
      req.on('response', (headers) => {
        status = Number(headers[':status'] ?? 0);
      });
      req.on('data', (chunk: string) => {
        text += chunk;
      });
      req.on('end', () => {
        let reason: string | null = null;
        if (text) {
          try {
            const parsed = JSON.parse(text) as { reason?: unknown };
            if (typeof parsed.reason === 'string') reason = parsed.reason;
          } catch {
            reason = text.slice(0, 100);
          }
        }
        done(status, reason);
      });
      req.on('error', (err) => done(0, err.message));
      req.setTimeout(SEND_TIMEOUT_MS, () => {
        req.close();
        done(0, 'timeout');
      });
      req.end(JSON.stringify(apnsPayload(message)));
    });

  return {
    send,
    close: () => {
      for (const s of sessions.values()) s.close();
      sessions.clear();
    },
  };
}

/** A sender when a key is set up; otherwise null, said once in the log. */
export function apnsFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ApnsSender | null {
  const key = apnsKeyFromEnv(env);
  if (!key) {
    console.warn('push: APNS_KEY_ID with APNS_KEY_P8 or APNS_KEY_PATH not set, no pushes sent');
    return null;
  }
  return createApnsSender(key);
}
