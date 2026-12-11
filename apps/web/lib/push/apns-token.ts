/**
 * The provider token APNs takes instead of a certificate (phase945): an ES256
 * JWT signed with the team's .p8 key, `{ alg, kid }` over `{ iss, iat }`.
 * Apple refuses one older than an hour and one renewed more often than every
 * 20 minutes, so the sender keeps one for `TOKEN_LIFE_MS`.
 *
 * Signed as the App Store Connect calls are (memory: ES256 with
 * `dsaEncoding: 'ieee-p1363'` — a JWT wants the raw r‖s, not DER).
 */
import { sign } from 'node:crypto';

export const APNS_TEAM_ID = '5C84L6M8HT';
export const APNS_TOPIC = 'co.percho.app';
/** Between Apple's 20-minute floor and its one-hour ceiling. */
export const TOKEN_LIFE_MS = 45 * 60_000;

export const apnsJwtHeader = (keyId: string) => ({ alg: 'ES256', kid: keyId }) as const;

export const apnsJwtClaims = (teamId: string, nowMs: number) => ({
  iss: teamId,
  iat: Math.floor(nowMs / 1000),
});

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function apnsJwt(p: {
  keyId: string;
  teamId: string;
  keyPem: string;
  nowMs: number;
}): string {
  const input = `${part(apnsJwtHeader(p.keyId))}.${part(apnsJwtClaims(p.teamId, p.nowMs))}`;
  const signature = sign('sha256', Buffer.from(input), {
    key: p.keyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${input}.${signature.toString('base64url')}`;
}
