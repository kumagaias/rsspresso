import * as crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import type { ParsedFeed } from './feed-parser.js';
import { detectLanguage } from './feed-parser.js';
import { normalizeURL } from './ssrf.js';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, getItem } from './dynamodb.js';
import { summaryPolicyForFeed } from './cache-policy.js';

const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prd';

export interface CatalogFeedResult {
  feedId: string;
  title: string;
  url: string;
  description: string;
  topics: string[];
  existing: boolean;
}

/** Keep existing URL aliases usable while registering a recovered URL atomically. */
export async function saveRecoveredFeedUrl(feedId: string, oldUrl: string, newUrl: string, strategy: string): Promise<void> {
  const url = normalizeURL(newUrl);
  const urlHash = crypto.createHash('sha256').update(url).digest('hex');
  const now = Date.now();
  await docClient.send(new TransactWriteCommand({
    TransactItems: [
      { Put: {
        TableName: TABLE_NAME,
        Item: { PK: `URL#${urlHash}`, SK: 'FEED', feedId, url },
        ConditionExpression: 'attribute_not_exists(PK) OR feedId = :feedId',
        ExpressionAttributeValues: { ':feedId': feedId },
      } },
      { Update: {
        TableName: TABLE_NAME,
        Key: { PK: `FEED#${feedId}`, SK: 'META' },
        ConditionExpression: 'attribute_exists(PK)',
        UpdateExpression: 'SET #url = :url, lastFetch = :now, lastSuccess = :now, consecutiveFailures = :zero, fetchErrorCount = :zero, #status = :status, StatusPK = :statusPK, resurrectedAt = :now, resurrectionStrategy = :strategy, originalUrl = :oldUrl',
        ExpressionAttributeNames: { '#url': 'url', '#status': 'status' },
        ExpressionAttributeValues: { ':url': url, ':now': now, ':zero': 0, ':status': 'revived', ':statusPK': 'STATUS#revived', ':strategy': strategy, ':oldUrl': oldUrl },
      } },
    ],
  }));
}

export async function saveFeedToCatalog(
  url: string,
  feed: ParsedFeed,
  requestedTopics: string[] = []
): Promise<CatalogFeedResult> {
  const normalizedUrl = normalizeURL(url);
  const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex');
  const existingMapping = await getItem(`URL#${urlHash}`, 'FEED');
  if (existingMapping) {
    const existing = await getItem(`FEED#${existingMapping.feedId}`, 'META');
    return {
      feedId: existingMapping.feedId,
      title: String(existing?.title || feed.title).slice(0, 200),
      url: normalizedUrl,
      description: String(existing?.description || feed.description || '').slice(0, 500),
      topics: Array.isArray(existing?.topics) ? existing.topics : [],
      existing: true,
    };
  }

  const feedId = uuidv4();
  const now = Date.now();
  const topics = normalizeTopics(requestedTopics);
  const description = String(feed.description || '').trim().slice(0, 500);
  const siteUrl = safeSiteUrl(feed.link) || normalizedUrl;
  const summaryPolicy = summaryPolicyForFeed(normalizedUrl);

  const metadata = {
    PK: `FEED#${feedId}`,
    SK: 'META',
    feedId,
    StatusPK: 'STATUS#healthy',
    TimeSK: `TIME#${now}#${feedId}`,
    url: normalizedUrl,
    siteUrl,
    title: String(feed.title || 'Untitled Feed').trim().slice(0, 200),
    description,
    type: 'discovered',
    topics,
    lang: detectLanguage(feed),
    status: 'healthy',
    subscriberCount: 0,
    lastFetched: now,
    lastItemAt: feed.items[0]?.published || now,
    failCount: 0,
    flags: [],
    // Feed availability alone does not grant rights to republish article text.
    cacheSummaryAllowed: Boolean(summaryPolicy),
    ...(summaryPolicy ? { summaryPolicy: summaryPolicy.id } : {}),
  };

  const mapping = {
    PK: `URL#${urlHash}`,
    SK: 'FEED',
    feedId,
    url: normalizedUrl,
  };

  const topicItems = topics.map(topic => ({
      PK: `TOPIC#${topic}`,
      SK: `FEED#100#${feedId}`,
      TopicPK: `TOPIC#${topic.toLocaleLowerCase()}`,
      HealthSK: `HEALTH#100#${feedId}`,
      feedId,
      title: String(feed.title || 'Untitled Feed').slice(0, 200),
      description,
      topics,
      url: normalizedUrl,
      lang: detectLanguage(feed),
      status: 'healthy',
      subscriberCount: 0,
      lastItemAt: feed.items[0]?.published || now,
  }));

  try {
    await docClient.send(new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: TABLE_NAME, Item: mapping, ConditionExpression: 'attribute_not_exists(PK)' } },
        { Put: { TableName: TABLE_NAME, Item: metadata } },
        ...topicItems.map(Item => ({ Put: { TableName: TABLE_NAME, Item } })),
      ],
    }));
  } catch (error) {
    const winner = await getItem(`URL#${urlHash}`, 'FEED');
    if (!winner) throw error;
    const existing = await getItem(`FEED#${winner.feedId}`, 'META');
    if (!existing) throw error;
    return { feedId: winner.feedId, title: existing.title, url: normalizedUrl, description: existing.description || '', topics: existing.topics || [], existing: true };
  }

  return {
    feedId,
    title: String(feed.title || 'Untitled Feed').trim().slice(0, 200),
    url: normalizedUrl,
    description,
    topics,
    existing: false,
  };
}

function normalizeTopics(topics: string[]): string[] {
  if (!Array.isArray(topics)) return [];
  return [...new Set(topics
    .filter((topic): topic is string => typeof topic === 'string')
    .map(topic => topic.trim().slice(0, 80))
    .filter(Boolean))]
    .slice(0, 5);
}

function safeSiteUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href.slice(0, 2048);
  } catch {
    return null;
  }
}
