/**
 * Catalog & Graveyard Handlers
 */

import { queryItems, getItem } from '../lib/dynamodb.js';

/**
 * Calculate health score for feed
 */
function calculateHealthScore(feed: any): number {
  let score = 100;

  // Recency penalty
  if (feed.lastItemAt) {
    const daysSinceLastItem = (Date.now() - feed.lastItemAt) / 86400000;
    if (daysSinceLastItem > 90) {
      score -= 50;
    } else if (daysSinceLastItem > 30) {
      score -= 20;
    }
  }

  // Failure penalty
  score -= feed.failCount * 10;

  // Status override
  if (feed.status === 'dead') score = 0;
  if (feed.status === 'revived') score += 20;

  return Math.max(0, Math.min(100, score));
}

/**
 * Get reported feeds (threshold check)
 */
async function getReportedFeeds(): Promise<Map<string, number>> {
  const reported = new Map<string, number>();

  // This would query all REPORT# entries
  // For simplicity, returning empty map (would need scan or separate index)
  
  return reported;
}

/**
 * search_catalog tool
 */
export async function handleSearchCatalog(
  topic?: string,
  lang?: string,
  limit: number = 100
) {
  let items: any[] = [];

  if (topic) {
    // Query by topic using GSI2
    items = await queryItems(
      'TopicPK = :topic',
      { ':topic': `TOPIC#${topic}` },
      limit,
      true,
      'GSI2-TopicIndex'
    );
  } else {
    // For "all topics", we'd need to scan or query multiple topics
    // Simplified: return empty for now, would need better indexing
    items = [];
  }

  // Filter by language
  const feedIds = items.map(i => i.feedId);
  const feeds = [];

  for (const feedId of feedIds.slice(0, limit)) {
    const feed = await getItem(`FEED#${feedId}`, 'META');
    if (!feed) continue;

    if (lang && feed.lang !== lang) continue;

    // Hide reported feeds (threshold check)
    const reported = await getReportedFeeds();
    if (reported.has(feedId) && reported.get(feedId)! >= 5) {
      continue;
    }

    feeds.push({
      id: feedId,
      title: feed.title,
      url: feed.url,
      topics: feed.topics,
      lang: feed.lang,
      status: feed.status,
      subscribers: feed.subscriberCount,
      lastItemAt: feed.lastItemAt,
      healthScore: calculateHealthScore(feed),
    });
  }

  // Sort by health score
  feeds.sort((a, b) => b.healthScore - a.healthScore);

  return {
    feeds,
    total: feeds.length,
    topic,
    lang,
  };
}

/**
 * Public catalog API (GET /v1/catalog)
 */
export async function handleCatalogAPI(query: {
  topic?: string;
  lang?: string;
  limit?: number;
  offset?: string;
}) {
  const result = await handleSearchCatalog(
    query.topic,
    query.lang,
    query.limit || 100
  );

  return {
    items: result.feeds,
    total: result.total,
    nextOffset: undefined, // Would implement pagination token
  };
}

/**
 * Public graveyard API (GET /v1/graveyard)
 */
export async function handleGraveyardAPI(query: { limit?: number; offset?: string }) {
  const limit = query.limit || 100;

  // Query STATUS#dead using GSI3
  const result = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#dead' },
    limit,
    false, // Newest first
    'GSI3-StatusIndex'
  );

  const deadFeeds = [];

  for (const item of result) {
    const feed = await getItem(`FEED#${item.feedId}`, 'META');
    if (!feed) continue;

    deadFeeds.push({
      id: item.feedId,
      title: feed.title,
      url: feed.url,
      siteUrl: feed.siteUrl,
      tombstonedAt: feed.tombstonedAt,
      lastItemAt: feed.lastItemAt,
    });
  }

  // Count revived feeds
  const revivedResult = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#revived' },
    1000,
    false,
    'GSI3-StatusIndex'
  );
  const revivedCount = revivedResult.length;

  const totalDead = deadFeeds.length;
  const resurrectionRate = Math.round(
    (revivedCount / (totalDead + revivedCount)) * 100
  );

  return {
    items: deadFeeds,
    stats: {
      totalDead,
      totalRevived: revivedCount,
      resurrectionRate,
    },
    nextOffset: undefined, // Would implement pagination token
  };
}

/**
 * report_feed tool
 */
export async function handleReportFeed(
  feedId: string,
  reason: string,
  userId: string
) {
  // Check if feed exists
  const feed = await getItem(`FEED#${feedId}`, 'META');
  if (!feed) {
    throw new Error('Feed not found');
  }

  // Create report entry
  await putItem({
    PK: `REPORT#${feedId}`,
    SK: `R#${Date.now()}`,
    reason,
    userId,
    ttl: Math.floor(Date.now() / 1000) + 90 * 86400, // 90 days TTL
  });

  // Count total reports for this feed
  const reports = await queryItems(
    'PK = :pk AND begins_with(SK, :sk)',
    { ':pk': `REPORT#${feedId}`, ':sk': 'R#' }
  );
  const reportCount = reports.length;

  // Auto-hide if threshold reached
  const threshold = 5;
  if (reportCount >= threshold) {
    await updateItem(`FEED#${feedId}`, 'META', {
      flags: [...(feed.flags || []), 'reported'],
    });
  }

  return {
    feedId,
    message: 'Report submitted successfully',
    totalReports: reportCount,
    threshold,
  };
}

// Re-export helpers
import { putItem, updateItem } from '../lib/dynamodb.js';
