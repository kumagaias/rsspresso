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

  // Scan all users to find matching API key
  // Note: This is inefficient for large user bases. Consider using GSI with API key hash.
  const { docClient } = await import('./dynamodb.js');
  const { QueryCommand, ScanCommand } = await import('@aws-sdk/lib-dynamodb');
  
  const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
  
  try {
    // Scan users (we need a better index in production)
    const result = await docClient.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: 'SK = :sk',
        ExpressionAttributeValues: {
          ':sk': 'PROFILE',
        },
        Limit: 100, // Limit for performance
      })
    );

    if (!result.Items) {
      return null;
    }

    // Check each user's API key hash
    for (const item of result.Items) {
      const valid = await verifyApiKey(apiKey, item.apiKeyHash);
      if (valid) {
        // Extract user ID from PK (USER#<uuid>)
        const userId = item.PK.replace('USER#', '');
        return userId;
      }
    }

    return null;
  } catch (error) {
    console.error('Authentication error:', error);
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
