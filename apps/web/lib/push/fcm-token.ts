/**
 * What Google takes for an access token to FCM's HTTP v1 API: an RS256 JWT
 * signed with the Firebase service account's private key, `{ alg, typ, kid }`
 * over `{ iss, scope, aud, iat, exp }`. It is exchanged at `GOOGLE_TOKEN_URL`
 * for a bearer token that lasts an hour; the sender (`fcm.ts`) keeps that one
 * until shortly before it ends.
 *
 * Node's `crypto` alone, as the APNs token is made (`apns-token.ts`): no
 * `firebase-admin`, no `google-auth-library`.
 */
import { sign } from 'node:crypto';

/** Where the JWT is exchanged, and so the `aud` it must name. */
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
/** The one thing the access token may do: send messages. */
export const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** Google refuses an assertion that asks for more than an hour. */
export const ASSERTION_LIFE_S = 3600;
export const JWT_GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

export const fcmJwtHeader = (keyId: string | null) => ({
  alg: 'RS256' as const,
  typ: 'JWT' as const,
  ...(keyId ? { kid: keyId } : {}),
});

export const fcmJwtClaims = (clientEmail: string, nowMs: number) => {
  const iat = Math.floor(nowMs / 1000);
  return {
    iss: clientEmail,
    scope: FCM_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat,
    exp: iat + ASSERTION_LIFE_S,
  };
};

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function fcmJwt(p: {
  clientEmail: string;
  keyId: string | null;
  keyPem: string;
  nowMs: number;
}): string {
  const input = `${part(fcmJwtHeader(p.keyId))}.${part(fcmJwtClaims(p.clientEmail, p.nowMs))}`;
  // An RSA key with SHA-256 signs RSASSA-PKCS1-v1_5, which is what RS256 names.
  const signature = sign('sha256', Buffer.from(input), p.keyPem);
  return `${input}.${signature.toString('base64url')}`;
}
