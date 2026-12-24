import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FCM_SCOPE, GOOGLE_TOKEN_URL, fcmJwt, fcmJwtClaims, fcmJwtHeader } from './fcm-token';

const decode = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as unknown;

const email = 'firebase-adminsdk-abc12@percho-test.iam.gserviceaccount.com';

describe('fcmJwt', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  it('is RS256 with the key id when the account file has one', () => {
    expect(fcmJwtHeader('0123abcd')).toEqual({ alg: 'RS256', typ: 'JWT', kid: '0123abcd' });
    expect(fcmJwtHeader(null)).toEqual({ alg: 'RS256', typ: 'JWT' });
  });

  it('claims the messaging scope from the account, for Google’s token URL, for an hour', () => {
    expect(fcmJwtClaims(email, 1_765_000_000_999)).toEqual({
      iss: email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_765_000_000,
      exp: 1_765_003_600,
    });
    expect(FCM_SCOPE).toBe('https://www.googleapis.com/auth/firebase.messaging');
    expect(GOOGLE_TOKEN_URL).toBe('https://oauth2.googleapis.com/token');
  });

  it('signs header.claims with a signature the public key verifies', () => {
    const jwt = fcmJwt({ clientEmail: email, keyId: '0123abcd', keyPem, nowMs: 1_765_000_000_000 });
    const [h, c, s] = jwt.split('.');
    expect(decode(h ?? '')).toEqual({ alg: 'RS256', typ: 'JWT', kid: '0123abcd' });
    expect(decode(c ?? '')).toMatchObject({ iss: email, iat: 1_765_000_000, exp: 1_765_003_600 });
    const signature = Buffer.from(s ?? '', 'base64url');
    // RSASSA-PKCS1-v1_5 over a 2048-bit key: 256 bytes.
    expect(signature.length).toBe(256);
    expect(verify('sha256', Buffer.from(`${h}.${c}`), publicKey, signature)).toBe(true);
  });
});
