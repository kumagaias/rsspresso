import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const dynamodb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export class RateLimitStoreUnavailableError extends Error {
  constructor() {
    super('Rate limit store unavailable');
    this.name = 'RateLimitStoreUnavailableError';
  }
}

export async function consumeRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowNumber = Math.floor(now / windowMs);
  const windowStart = windowNumber * windowMs;
  const identityHash = createHash('sha256').update(`${scope}:${identity || 'unknown'}`).digest('hex');

  try {
    const result = await dynamodb.send(new UpdateCommand({
      TableName: TABLE_NAME,
      Key: {
        PK: `RATE#${scope}#${identityHash}`,
        SK: `WINDOW#${windowNumber}`,
      },
      UpdateExpression: 'SET #expires = :expires ADD #count :one',
      ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
      ExpressionAttributeNames: {
        '#expires': 'ttl',
        '#count': 'requestCount',
      },
      ExpressionAttributeValues: {
        ':expires': Math.floor((windowStart + windowMs * 2) / 1000),
        ':one': 1,
        ':limit': limit,
      },
      ReturnValues: 'UPDATED_NEW',
    }));

    const count = Number(result.Attributes?.requestCount || 1);
    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      resetAt: windowStart + windowMs,
    };
  } catch (error) {
    if ((error as { name?: string })?.name === 'ConditionalCheckFailedException') {
      return { allowed: false, remaining: 0, resetAt: windowStart + windowMs };
    }
    throw new RateLimitStoreUnavailableError();
  }
}

export function checkRateLimit(userId: string): Promise<RateLimitResult> {
  return consumeRateLimit('mcp', userId, 100, 60 * 60 * 1000);
}
