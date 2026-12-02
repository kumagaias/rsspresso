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
    const keys = [...new Set([topic.trim().toLocaleLowerCase(), topic.trim()])];
    const groups = await Promise.all(keys.map(key => queryItems(
      'TopicPK = :topic', { ':topic': `TOPIC#${key}` }, limit, true, 'GSI2-TopicIndex'
    )));
    items = [...new Map(groups.flat().map(item => [item.feedId, item])).values()];
  } else {
    const groups = await Promise.all(['healthy', 'stale', 'failing', 'revived'].map(status =>
      queryItems('StatusPK = :status', { ':status': `STATUS#${status}` }, limit, false, 'GSI3-StatusIndex')
    ));
    const seen = new Set<string>();
    items = groups.flat().filter(item => {
      if (typeof item.feedId !== 'string' || seen.has(item.feedId)) return false;
      seen.add(item.feedId);
      return true;
    });
  }

  // Topic and legacy status index records can be stale. Read current metadata
  // before presenting URLs, status or moderation flags.
  const current = await Promise.all(items.map(item =>
    typeof item.feedId === 'string' ? getItem(`FEED#${item.feedId}`, 'META') : null
  ));
  items = current.filter(item => item && item.status !== 'dead' && !item.flags?.includes('reported'));

  // Filter by language and format response
  const feeds = [];

  for (const item of items) {
    // Filter by language if specified
    if (lang && item.lang !== lang) continue;

    feeds.push({
      id: item.feedId,
      title: item.title,
      url: item.url,
      description: item.description || '',
      topics: Array.isArray(item.topics) ? item.topics : topic ? [topic] : [],
      lang: item.lang || 'en',
      status: item.status || 'healthy',
      subscribers: item.subscriberCount || 0,
      lastItemAt: item.lastItemAt || 0,
      healthScore: calculateHealthScore({
        lastItemAt: item.lastItemAt || 0,
        failCount: 0,
        status: item.status || 'healthy',
      }),
    });
    if (feeds.length >= limit) break;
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
  const resurrectionRate = totalDead + revivedCount
    ? Math.round((revivedCount / (totalDead + revivedCount)) * 100)
    : 0;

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
    SK: `R#${userId}`,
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
