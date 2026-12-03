import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Code and link are separate proofs of the same email challenge. */
export function newLoginProof(): { code: string; token: string } {
  return {
    code: String(randomInt(100_000_000)).padStart(8, '0'),
    token: randomBytes(32).toString('base64url'),
  };
}

/** A secret pepper prevents offline guessing of short codes from stored hashes. */
export function digestLoginProof(key: string, challengeId: string, kind: 'code' | 'link', proof: string): string {
  if (!key || !challengeId) throw new Error('Missing login proof context');
  return createHmac('sha256', key).update(JSON.stringify(['rsspresso-login-v1', challengeId, kind, proof])).digest('hex');
}

export function matchesLoginProof(key: string, challengeId: string, kind: 'code' | 'link', proof: string, expected: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(expected)) return false;
  if (kind === 'code' ? !/^\d{8}$/.test(proof) : !/^[A-Za-z0-9_-]{43}$/.test(proof)) return false;
  const actual = Buffer.from(digestLoginProof(key, challengeId, kind, proof), 'hex');
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}
