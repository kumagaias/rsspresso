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
export async function getItem(PK: string, SK: string): Promise<any | null> {
  const result = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK, SK },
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
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  return getItem(`USER#${userId}`, 'PROFILE');
}

export async function createUserProfile(userId: string, apiKeyHash: string): Promise<void> {
  const profile: UserProfile = {
    PK: `USER#${userId}`,
    SK: 'PROFILE',
    apiKeyHash,
    createdAt: Date.now(),
    interests: [],
    dailyQuota: {
      discover: 0,
      submit: 0,
      lastReset: Date.now(),
    },
  };
  await putItem(profile);
}

export async function getUserSubscriptions(userId: string): Promise<UserSubscription[]> {
  return queryItems(
    'PK = :pk AND begins_with(SK, :sk)',
    { ':pk': `USER#${userId}`, ':sk': 'SUB#' }
  );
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
    const items = await getFeedItems(feedId, { limit: 50 });
    
    // Filter items after lastReadPosition or since timestamp
    const unread = items.filter(item => {
      if (sub.lastReadPosition && item.SK <= sub.lastReadPosition) {
        return false;
      }
      if (since && item.published < since) {
        return false;
      }
      return true;
    });
    
    allItems.push(...unread);
  }
  
  // Sort by published date (newest first)
  allItems.sort((a, b) => b.published - a.published);
  
  return allItems;
}
