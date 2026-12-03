/**
 * DynamoDB Operations
 * 
 * Single table design for rsspresso
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
  BatchWriteCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'ap-northeast-1',
});

export const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prod';

// Entity types
export interface UserProfile {
  PK: string; // USER#<uuid>
  SK: string; // PROFILE
  apiKeyHash: string;
  apiKeyId?: string;
  apiKeyIssuedAt?: number;
  encryptedApiKey?: string;
  createdAt: number;
  interests: string[];
  dailyQuota: {
    discover: number;
    submit: number;
    lastReset: number;
  };
}

export interface UserSubscription {
  PK: string; // USER#<uuid>
  SK: string; // SUB#<feedId>
  subscribedAt: number;
  lastReadPosition?: string; // ITEM SK value
}

export interface FeedMetadata {
  PK: string; // FEED#<uuid>
  SK: string; // META
  url: string;
  siteUrl: string;
  title: string;
  description?: string;
  type: 'discovered' | 'generated';
  topics: string[];
  lang: string;
  status: 'healthy' | 'stale' | 'failing' | 'dead' | 'revived';
  subscriberCount: number;
  etag?: string;
  lastModified?: string;
  lastFetched: number;
  lastItemAt?: number;
  failCount: number;
  lastHttpStatus?: number;
  flags: string[];
  tombstonedAt?: number;
  ttl?: number;
}

export interface FeedItem {
  PK: string; // FEED#<uuid>
  SK: string; // ITEM#<reverse_timestamp>#<hash>
  title: string;
  link: string;
  summary: string;
  published: number;
  tags: string[];
  flags: string[];
  ttl: number;
}

// Helper functions
export async function getItem(PK: string, SK: string, consistentRead = false): Promise<any | null> {
  const result = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK, SK },
      ConsistentRead: consistentRead,
    })
  );
  return result.Item || null;
}

export async function putItem(item: any): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: item,
    })
  );
}

export async function updateItem(
  PK: string,
  SK: string,
  updates: Record<string, any>
): Promise<void> {
  const updateExpression = [];
  const expressionAttributeNames: Record<string, string> = {};
  const expressionAttributeValues: Record<string, any> = {};

  for (const [key, value] of Object.entries(updates)) {
    updateExpression.push(`#${key} = :${key}`);
    expressionAttributeNames[`#${key}`] = key;
    expressionAttributeValues[`:${key}`] = value;
  }

  await docClient.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { PK, SK },
      UpdateExpression: `SET ${updateExpression.join(', ')}`,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
    })
  );
}

export async function deleteItem(PK: string, SK: string): Promise<void> {
  await docClient.send(
    new DeleteCommand({
      TableName: TABLE_NAME,
      Key: { PK, SK },
    })
  );
}

export async function queryItems(
  keyCondition: string,
  expressionValues: Record<string, any>,
  limit?: number,
  scanForward: boolean = true,
  indexName?: string
): Promise<any[]> {
  const params: any = {
    TableName: TABLE_NAME,
    KeyConditionExpression: keyCondition,
    ExpressionAttributeValues: expressionValues,
    Limit: limit,
    ScanIndexForward: scanForward,
  };

  if (indexName) {
    params.IndexName = indexName;
  }

  const result = await docClient.send(new QueryCommand(params));
  return result.Items || [];
}

export async function batchWrite(items: any[]): Promise<void> {
  // Split into batches of 25 (DynamoDB limit)
  const batches = [];
  for (let i = 0; i < items.length; i += 25) {
    batches.push(items.slice(i, i + 25));
  }

  for (const batch of batches) {
    await docClient.send(
      new BatchWriteCommand({
        RequestItems: {
          [TABLE_NAME]: batch.map(item => ({
            PutRequest: { Item: item },
          })),
        },
      })
    );
  }
}

// User operations
export async function getUserProfile(userId: string, consistentRead = false): Promise<UserProfile | null> {
  return getItem(`USER#${userId}`, 'PROFILE', consistentRead);
}

export async function replaceUserApiKey(
  userId: string,
  apiKeyHash: string,
  apiKeyId: string,
  issuedAt: number,
  encryptedApiKey: string
): Promise<void> {
  const existing = await getUserProfile(userId);
  const transactItems: Array<Record<string, unknown>> = [];
  if (existing?.apiKeyId && existing.apiKeyId !== apiKeyId) {
    transactItems.push({
      Delete: {
        TableName: TABLE_NAME,
        Key: { PK: `APIKEY#${existing.apiKeyId}`, SK: 'USER' },
      },
    });
  }
  transactItems.push(
    {
      Update: {
        TableName: TABLE_NAME,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression: 'SET #hash = :hash, #id = :id, #issued = :issued, #encrypted = :encrypted, #created = if_not_exists(#created, :created), #interests = if_not_exists(#interests, :interests), #quota = if_not_exists(#quota, :quota)',
        ConditionExpression: existing?.apiKeyId ? '#id = :previousId' : 'attribute_not_exists(#id)',
        ExpressionAttributeNames: {
          '#hash': 'apiKeyHash',
          '#id': 'apiKeyId',
          '#issued': 'apiKeyIssuedAt',
          '#encrypted': 'encryptedApiKey',
          '#created': 'createdAt',
          '#interests': 'interests',
          '#quota': 'dailyQuota',
        },
        ExpressionAttributeValues: {
          ':hash': apiKeyHash,
          ':id': apiKeyId,
          ':issued': issuedAt,
          ':encrypted': encryptedApiKey,
          ':created': existing?.createdAt || issuedAt,
          ':interests': existing?.interests || [],
          ':quota': existing?.dailyQuota || { discover: 0, submit: 0, lastReset: issuedAt },
          ...(existing?.apiKeyId ? { ':previousId': existing.apiKeyId } : {}),
        },
      },
    },
    {
      Put: {
        TableName: TABLE_NAME,
        Item: { PK: `APIKEY#${apiKeyId}`, SK: 'USER', userId, createdAt: issuedAt },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    }
  );

  try {
    await docClient.send(new TransactWriteCommand({ TransactItems: transactItems as never[] }));
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionCanceledException') {
      const current = await getUserProfile(userId);
      if ((current?.apiKeyId || null) !== (existing?.apiKeyId || null)) {
        throw new ApiKeyRotationConflictError();
      }
    }
    throw error;
  }
}

export class ApiKeyRotationConflictError extends Error {
  constructor() {
    super('API token changed during issuance');
    this.name = 'ApiKeyRotationConflictError';
  }
}

export async function getUserSubscriptions(userId: string): Promise<UserSubscription[]> {
  const subscriptions: UserSubscription[] = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const page = await docClient.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: { ':pk': `USER#${userId}`, ':sk': 'SUB#' },
      ExclusiveStartKey: cursor,
    }));
    subscriptions.push(...(page.Items || []) as UserSubscription[]);
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return subscriptions;
}

// Feed operations
export async function getFeedMetadata(feedId: string): Promise<FeedMetadata | null> {
  return getItem(`FEED#${feedId}`, 'META');
}

export async function createFeedMetadata(
  feedId: string,
  metadata: Omit<FeedMetadata, 'PK' | 'SK'>
): Promise<void> {
  await putItem({
    PK: `FEED#${feedId}`,
    SK: 'META',
    ...metadata,
  });
}

export async function getFeedItems(
  feedId: string,
  options?: { limit?: number; lastEvaluatedKey?: any }
): Promise<FeedItem[]> {
  return queryItems(
    'PK = :pk AND begins_with(SK, :sk)',
    { ':pk': `FEED#${feedId}`, ':sk': 'ITEM#' },
    options?.limit,
    false // Newest first
  );
}

export async function getUnreadItems(
  userId: string,
  since?: number
): Promise<FeedItem[]> {
  // Get user subscriptions
  const subs = await getUserSubscriptions(userId);
  
  const allItems: FeedItem[] = [];
  
  for (const sub of subs) {
    const feedId = sub.SK.replace('SUB#', '');
    const readKeys = new Set<string>();
    let readCursor: Record<string, unknown> | undefined;
    do {
      const readPage = await docClient.send(new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': `USER#${userId}`, ':prefix': `READ#${feedId}#` },
        ProjectionExpression: 'SK',
        ExclusiveStartKey: readCursor,
      }));
      for (const marker of readPage.Items || []) if (typeof marker.SK === 'string') readKeys.add(marker.SK);
      readCursor = readPage.LastEvaluatedKey;
    } while (readCursor);
    let cursor: Record<string, unknown> | undefined;
    let unreadCount = 0;
    let reachedLegacyPosition = false;
    do {
      const page = await docClient.send(new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
        ExpressionAttributeValues: { ':pk': `FEED#${feedId}`, ':sk': 'ITEM#' },
        ScanIndexForward: false,
        Limit: 50,
        ExclusiveStartKey: cursor,
      }));
      for (const item of (page.Items || []) as FeedItem[]) {
        if (unreadCount >= 50) break;
        if (item.ttl && item.ttl <= Math.floor(Date.now() / 1000)) continue;
        if (sub.lastReadPosition && item.SK <= sub.lastReadPosition) {
          reachedLegacyPosition = true;
          break;
        }
        if (since && item.published < since) continue;
        if (!readKeys.has(`READ#${feedId}#${item.SK}`)) { allItems.push(item); unreadCount++; }
      }
      cursor = page.LastEvaluatedKey;
    } while (cursor && unreadCount < 50 && !reachedLegacyPosition);
  }
  
  // Sort by published date (newest first)
  allItems.sort((a, b) => b.published - a.published);
  
  return allItems;
}
