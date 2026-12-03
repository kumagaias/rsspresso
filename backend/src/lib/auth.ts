/**
 * Authentication & Authorization
 * 
 * API key-based authentication with bcrypt hashing
 */

import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { getItem, getUserProfile, replaceUserApiKey } from './dynamodb.js';
import { encryptUserToken } from './token-vault.js';
import { tokenEncryptionKey } from './cognito-broker.js';

const BCRYPT_ROUNDS = 12;

/**
 * Generate a new API key
 */
export function generateApiKey(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Hash an API key for storage
 */
export async function hashApiKey(key: string): Promise<string> {
  return bcrypt.hash(key, BCRYPT_ROUNDS);
}

/**
 * Verify an API key against stored hash
 */
export async function verifyApiKey(key: string, hash: string): Promise<boolean> {
  return bcrypt.compare(key, hash);
}

/**
 * Authenticate request and return user ID
 */
export async function authenticate(apiKey: string): Promise<string | null> {
  if (!apiKey) {
    return null;
  }

  const apiKeyId = crypto.createHash('sha256').update(apiKey).digest('hex');
  const mapping = await getItem(`APIKEY#${apiKeyId}`, 'USER', true);
  if (mapping) {
    if (typeof mapping.userId !== 'string') return null;
    // Once Cognito replaces legacy email-code issuance, old anonymous email
    // identities must not retain indefinitely usable bearer tokens.
    if (process.env.COGNITO_BROKER_ENABLED === 'true' && /^email-[a-f0-9]{64}$/.test(mapping.userId)) return null;
    const profile = await getUserProfile(mapping.userId, true);
    return profile?.apiKeyId === apiKeyId ? mapping.userId : null;
  }

  // Legacy anonymous keys have no lookup record and are no longer accepted.
  // Scanning and comparing every bcrypt hash for arbitrary input also creates
  // an expensive unauthenticated path.
  return null;
}

export async function issueApiKeyForUser(userId: string): Promise<{ apiKey: string; issuedAt: number }> {
  const apiKey = generateApiKey();
  const apiKeyHash = await hashApiKey(apiKey);
  const apiKeyId = crypto.createHash('sha256').update(apiKey).digest('hex');
  const issuedAt = Date.now();
  const encryptedApiKey = encryptUserToken(apiKey, userId, await tokenEncryptionKey());
  await replaceUserApiKey(userId, apiKeyHash, apiKeyId, issuedAt, encryptedApiKey);
  return { apiKey, issuedAt };
}
