/**
 * Authentication & Authorization
 * 
 * API key-based authentication with bcrypt hashing
 */

import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { getUserProfile, createUserProfile } from './dynamodb.js';

const BCRYPT_ROUNDS = 12;

/**
 * Generate a new API key
 */
export function generateApiKey(): string {
  return uuidv4();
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

  // For demo purposes, we'll use a simple lookup
  // In production, you might want to cache this or use a more efficient lookup
  
  // Extract user ID from key (first part before first hyphen)
  // This is a simplification - in production, use proper key->user mapping
  const userId = apiKey.split('-')[0];
  
  try {
    const profile = await getUserProfile(userId);
    if (!profile) {
      return null;
    }

    const valid = await verifyApiKey(apiKey, profile.apiKeyHash);
    if (!valid) {
      return null;
    }

    return userId;
  } catch (error) {
    return null;
  }
}

/**
 * Create a new user with API key
 */
export async function createUser(): Promise<{ userId: string; apiKey: string }> {
  const userId = uuidv4();
  const apiKey = generateApiKey();
  const hash = await hashApiKey(apiKey);

  await createUserProfile(userId, hash);

  return { userId, apiKey };
}

/**
 * Check and update daily quota
 */
export async function checkQuota(
  userId: string,
  quotaType: 'discover' | 'submit'
): Promise<{ allowed: boolean; remaining: number }> {
  const profile = await getUserProfile(userId);
  if (!profile) {
    return { allowed: false, remaining: 0 };
  }

  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  // Reset quota if more than 24 hours have passed
  if (now - profile.dailyQuota.lastReset > oneDayMs) {
    profile.dailyQuota = {
      discover: 0,
      submit: 0,
      lastReset: now,
    };
  }

  const limits = {
    discover: 50, // 50 discoveries per day
    submit: 10, // 10 submissions per day
  };

  const current = profile.dailyQuota[quotaType];
  const limit = limits[quotaType];
  const allowed = current < limit;

  return {
    allowed,
    remaining: Math.max(0, limit - current),
  };
}

/**
 * Increment quota counter
 */
export async function incrementQuota(
  userId: string,
  quotaType: 'discover' | 'submit'
): Promise<void> {
  const profile = await getUserProfile(userId);
  if (!profile) {
    throw new Error('User not found');
  }

  profile.dailyQuota[quotaType]++;

  // Update in database
  const { PK, SK, ...profileData } = profile as any;
  await putItem({
    PK: `USER#${userId}`,
    SK: 'PROFILE',
    ...profileData,
  });
}

// Re-export for convenience
import { putItem } from './dynamodb.js';
