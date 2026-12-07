/**
 * Mock session token helpers (POC only).
 *
 * Produces a JWT-shaped string `header.payload.signature` using base64url segments so the
 * contract matches production. The "signature" is a non-cryptographic FNV-1a digest and only
 * exists so tokens look and behave realistically. Real signing and verification happen server-side
 * (see SessionValidatorMock in Phase 5).
 */

import type { DashTier } from './messages';

export interface MockTokenPayload {
  orderId: string;
  userId: string;
  tier: DashTier;
  durationSec: number;
  maxPointsCap: number;
  nonce: string;
  /** Issued-at, seconds since epoch. */
  iat: number;
  /** Expiry, seconds since epoch. */
  exp: number;
}

export type MockTokenClaims = Omit<MockTokenPayload, 'nonce' | 'iat' | 'exp'>;

const MOCK_HEADER = { alg: 'HS256-MOCK', typ: 'JWT' } as const;
const MOCK_SECRET = 'oinker-dash-poc-not-a-real-secret';

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(segment: string): string {
  const padding = segment.length % 4 === 0 ? '' : '='.repeat(4 - (segment.length % 4));
  const binary = atob(segment.replace(/-/g, '+').replace(/_/g, '/') + padding);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Hex nonce from crypto.getRandomValues. */
export function randomNonce(byteLength = 12): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Non-cryptographic FNV-1a digest (4 seeded rounds -> 128 bits of hex). POC only. */
function mockSign(input: string): string {
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  let out = '';
  for (const seed of seeds) {
    let hash = seed >>> 0;
    const data = `${MOCK_SECRET}:${seed}:${input}`;
    for (let i = 0; i < data.length; i += 1) {
      hash ^= data.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    out += hash.toString(16).padStart(8, '0');
  }
  return base64UrlEncode(out);
}

/** Mint a fresh single-session mock token. */
export function mintMockSessionToken(claims: MockTokenClaims, ttlSec = 15 * 60): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload: MockTokenPayload = { ...claims, nonce: randomNonce(), iat, exp: iat + ttlSec };
  const head = base64UrlEncode(JSON.stringify(MOCK_HEADER));
  const body = base64UrlEncode(JSON.stringify(payload));
  return `${head}.${body}.${mockSign(`${head}.${body}`)}`;
}

/** Decode and integrity-check a mock token. Returns null if malformed or tampered with. */
export function decodeMockSessionToken(token: string): MockTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, signature] = parts as [string, string, string];
  if (mockSign(`${head}.${body}`) !== signature) return null;
  try {
    const parsed: unknown = JSON.parse(base64UrlDecode(body));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (
      typeof p.orderId !== 'string' ||
      typeof p.userId !== 'string' ||
      typeof p.tier !== 'string' ||
      typeof p.durationSec !== 'number' ||
      typeof p.maxPointsCap !== 'number' ||
      typeof p.nonce !== 'string' ||
      typeof p.iat !== 'number' ||
      typeof p.exp !== 'number'
    ) {
      return null;
    }
    return parsed as MockTokenPayload;
  } catch {
    return null;
  }
}
