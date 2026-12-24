/**
 * Pushes to Android phones, straight to Google — Firebase Cloud Messaging's
 * HTTP v1 API, the counterpart of `apns.ts`. No Expo push service: the app
 * registers its native FCM token with `/api/mobile/push-device`.
 *
 * `POST /v1/projects/<project_id>/messages:send` with a bearer token Google
 * gives for a JWT signed by the Firebase service account (`fcm-token.ts`).
 * The token lasts an hour and is kept until `TOKEN_MARGIN_MS` before it ends;
 * sends that start together wait for the one exchange.
 *
 * The service account is ONE variable, `FCM_SERVICE_ACCOUNT`: the JSON file
 * Firebase downloads, base64-encoded (it holds a PEM with newlines, which
 * neither Vercel's field nor a line of `.env.local` keeps). Without it
 * `fcmFromEnv()` answers null and Android phones are passed over, as
 * `apnsFromEnv()` passes iPhones over without its key.
 *
 * Nothing here logs the key, the access token or a device token: an outcome
 * carries Google's code word for a refusal and nothing else.
 *
 * Plain Node (no `@/` imports), so `scripts/admin/` can run it under tsx.
 */
import { createPrivateKey } from 'node:crypto';
import type { PushOutcome } from './apns';
import { fcmGone, fcmMessage, fcmRefusal } from './fcm-payload';
import { GOOGLE_TOKEN_URL, JWT_GRANT, fcmJwt } from './fcm-token';
import type { PushMessage } from './payload';

export const FCM_HOST = 'https://fcm.googleapis.com';

const SEND_TIMEOUT_MS = 15_000;
/** An access token this close to its end is not used for one more send. */
export const TOKEN_MARGIN_MS = 5 * 60_000;

export interface FcmAccount {
  projectId: string;
  clientEmail: string;
  keyPem: string;
  /** `private_key_id`, sent as the JWT's `kid` when the file has it. */
  keyId: string | null;
}

export interface FcmSender {
  send(token: string, message: PushMessage): Promise<PushOutcome>;
}

/**
 * The service account from the environment; null when the variable is not
 * set, and null too when it is not a service account's JSON in base64 with a
 * private key Node can read — so a bad value is found here, not at each send.
 */
export function fcmAccountFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): FcmAccount | null {
  const encoded = env.FCM_SERVICE_ACCOUNT?.trim();
  if (!encoded) return null;
  try {
    const file = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as unknown;
    if (!file || typeof file !== 'object') return null;
    const { project_id, client_email, private_key, private_key_id } = file as Record<
      string,
      unknown
    >;
    if (typeof project_id !== 'string' || !project_id) return null;
    if (typeof client_email !== 'string' || !client_email) return null;
    if (typeof private_key !== 'string' || !private_key) return null;
    createPrivateKey(private_key);
    return {
      projectId: project_id,
      clientEmail: client_email,
      keyPem: private_key,
      keyId: typeof private_key_id === 'string' && private_key_id ? private_key_id : null,
    };
  } catch {
    return null;
  }
}

export function createFcmSender(
  account: FcmAccount,
  opts: { fetch?: typeof fetch; now?: () => number } = {},
): FcmSender {
  const request = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const url = `${FCM_HOST}/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`;
  let access: { token: string; until: number } | null = null;
  let asking: Promise<string> | null = null;

  const exchange = async (): Promise<string> => {
    const at = now();
    const res = await request(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: JWT_GRANT,
        assertion: fcmJwt({
          clientEmail: account.clientEmail,
          keyId: account.keyId,
          keyPem: account.keyPem,
          nowMs: at,
        }),
      }).toString(),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
      error?: unknown;
    } | null;
    if (!res.ok || typeof body?.access_token !== 'string' || !body.access_token) {
      // Google's code word (`invalid_grant`) only; never its description.
      const word = typeof body?.error === 'string' ? ` ${body.error}` : '';
      throw new Error(`google token ${res.status}${word}`);
    }
    const lifeMs = (typeof body.expires_in === 'number' ? body.expires_in : 0) * 1000;
    access = { token: body.access_token, until: at + lifeMs - TOKEN_MARGIN_MS };
    return body.access_token;
  };

  const bearer = (): Promise<string> => {
    if (access && now() < access.until) return Promise.resolve(access.token);
    asking ??= exchange().finally(() => {
      asking = null;
    });
    return asking;
  };

  const send = async (token: string, message: PushMessage): Promise<PushOutcome> => {
    const failed = (reason: string): PushOutcome => ({
      token,
      ok: false,
      status: 0,
      reason,
      gone: false,
    });
    let res: Response;
    try {
      res = await request(url, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await bearer()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(fcmMessage(token, message)),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch (err) {
      if (!(err instanceof Error)) return failed('request failed');
      return failed(err.name === 'TimeoutError' ? 'timeout' : err.message);
    }
    if (res.status === 200) return { token, ok: true, status: 200, reason: null, gone: false };
    // Google no longer takes the access token: the next send asks for another.
    if (res.status === 401) access = null;
    const refusal = fcmRefusal(await res.json().catch(() => null));
    return {
      token,
      ok: false,
      status: res.status,
      reason: refusal.reason,
      gone: fcmGone(refusal),
    };
  };

  return { send };
}

/** The sender made for a value of `FCM_SERVICE_ACCOUNT`, kept for the process. */
let made: { encoded: string; sender: FcmSender | null } | null = null;

/**
 * A sender when the service account is set up; otherwise null. One sender per
 * process, so a warm function and a long-running script keep their access
 * token from one call to the next.
 *
 * Not set says nothing — that is every deployment until a Firebase project
 * exists. Set but unreadable says so once, without the value.
 */
export function fcmFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): FcmSender | null {
  const encoded = env.FCM_SERVICE_ACCOUNT?.trim();
  if (!encoded) return null;
  if (made?.encoded !== encoded) {
    const account = fcmAccountFromEnv(env);
    if (!account) {
      console.warn(
        'push: FCM_SERVICE_ACCOUNT is not a base64 service-account JSON, no pushes to Android',
      );
    }
    made = { encoded, sender: account ? createFcmSender(account) : null };
  }
  return made.sender;
}
