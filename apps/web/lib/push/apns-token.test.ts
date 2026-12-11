import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { APNS_TEAM_ID, apnsJwt, apnsJwtClaims, apnsJwtHeader } from './apns-token';

const decode = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as unknown;

describe('apnsJwt', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  it('is ES256 with the key id over the team and the time in seconds', () => {
    expect(apnsJwtHeader('ABC123DEFG')).toEqual({ alg: 'ES256', kid: 'ABC123DEFG' });
    expect(apnsJwtClaims(APNS_TEAM_ID, 1_765_000_000_999)).toEqual({
      iss: '5C84L6M8HT',
      iat: 1_765_000_000,
    });
  });

  it('signs header.claims with a raw 64-byte signature that verifies', () => {
    const jwt = apnsJwt({
      keyId: 'ABC123DEFG',
      teamId: APNS_TEAM_ID,
      keyPem,
      nowMs: 1_765_000_000_000,
    });
    const [h, c, s] = jwt.split('.');
    expect(decode(h ?? '')).toEqual({ alg: 'ES256', kid: 'ABC123DEFG' });
    expect(decode(c ?? '')).toEqual({ iss: '5C84L6M8HT', iat: 1_765_000_000 });
    const signature = Buffer.from(s ?? '', 'base64url');
    expect(signature.length).toBe(64);
    expect(
      verify(
        'sha256',
        Buffer.from(`${h}.${c}`),
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        signature,
      ),
    ).toBe(true);
  });
});
