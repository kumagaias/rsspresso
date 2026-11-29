/**
 * Scheduled Tasks Handler
 * 
 * Tasks:
 * - fetch-feeds: Fetch all subscribed feeds (hourly)
 * - health-check: Check health of all feeds (daily)
 * - resurrect-feeds: Attempt resurrection of failing/dead feeds (daily)
 */

import type { ScheduledEvent } from 'aws-lambda';
import { fetchFeed } from './lib/feed-parser.js';
import { queryItems, putItem, updateItem } from './lib/dynamodb.js';
import { handleCheckFeedHealth, handleResurrectFeed } from './handlers/health.js';

/**
 * Fetch all feeds and update items
 */
async function fetchAllFeeds(): Promise<void> {
  console.log('Starting feed fetch task...');

  // Query all feeds with status=healthy or status=revived
  const feeds = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#healthy' },
    1000,
    false,
    'GSI3-StatusIndex'
  );

  const revivedFeeds = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#revived' },
    1000,
    false,
    'GSI3-StatusIndex'
  );

  const allFeeds = [...feeds, ...revivedFeeds];
  console.log(`Found ${allFeeds.length} active feeds to fetch`);

  let successCount = 0;
  let failCount = 0;

  for (const feed of allFeeds) {
    const feedId = feed.PK.split('#')[1];
    const feedUrl = feed.url;

    try {
      // Fetch feed
      const result = await fetchFeed(feedUrl);

      // Store items (limit to 50 most recent)
      const items = result.items.slice(0, 50);
      
      for (const item of items) {
        const itemId = item.link || item.guid || `${feedId}-${Date.now()}`;
        const crypto = await import('crypto');
        const itemHash = crypto.createHash('sha256').update(itemId).digest('hex').substring(0, 16);

        await putItem({
          PK: `FEED#${feedId}`,
          SK: `ITEM#${itemHash}`,
          title: item.title,
          link: item.link,
          summary: item.summary,
          published: item.published,
          guid: item.guid,
          createdAt: Date.now(),
          ttl: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60, // Keep for 90 days
        });
      }

      // Update feed metadata
      await updateItem(
        `FEED#${feedId}`,
        'META',
        {
          lastFetch: Date.now(),
          lastSuccess: Date.now(),
          consecutiveFailures: 0,
          itemCount: items.length,
        }
      );

      successCount++;
    } catch (err: any) {
      console.error(`Failed to fetch ${feedUrl}:`, err.message);

      // Increment failure count
      const consecutiveFailures = (feed.consecutiveFailures || 0) + 1;
      await updateItem(
        `FEED#${feedId}`,
        'META',
        {
          lastFetch: Date.now(),
          consecutiveFailures,
          lastError: err.message,
        }
      );

      failCount++;
    }
  }

  console.log(`Feed fetch complete: ${successCount} success, ${failCount} failed`);
}

/**
 * Check health of all feeds
 */
async function checkAllFeedsHealth(): Promise<void> {
  console.log('Starting health check task...');

  // Query all feeds
  const feeds = await queryItems(
    'begins_with(PK, :prefix)',
    { ':prefix': 'FEED#' },
    1000
  );

  console.log(`Checking health of ${feeds.length} feeds`);

  let healthyCount = 0;
  let staleCount = 0;
  let failingCount = 0;
  let deadCount = 0;

  for (const feed of feeds) {
    if (feed.SK !== 'META') continue;

    const feedId = feed.PK.split('#')[1];

    try {
      const result = await handleCheckFeedHealth(feedId, 'system');

      if (result.status === 'healthy' || result.status === 'revived') {
        healthyCount++;
      } else if (result.status === 'stale') {
        staleCount++;
      } else if (result.status === 'failing') {
        failingCount++;
      } else if (result.status === 'dead') {
        deadCount++;
      }
    } catch (err) {
      console.error(`Failed to check health for ${feedId}:`, err);
    }
  }

  console.log(
    `Health check complete: ${healthyCount} healthy, ${staleCount} stale, ${failingCount} failing, ${deadCount} dead`
  );
}

/**
 * Resurrect failing and dead feeds
 */
async function resurrectDeadFeeds(): Promise<void> {
  console.log('Starting resurrection task...');

  // Query failing and dead feeds
  const failingFeeds = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#failing' },
    100,
    false,
    'GSI3-StatusIndex'
  );

  const deadFeeds = await queryItems(
    'StatusPK = :status',
    { ':status': 'STATUS#dead' },
    100,
    false,
    'GSI3-StatusIndex'
  );

  const allFeeds = [...failingFeeds, ...deadFeeds];
  console.log(`Found ${allFeeds.length} feeds to resurrect`);

  let successCount = 0;
  let failCount = 0;

  for (const feed of allFeeds) {
    const feedId = feed.PK.split('#')[1];

    // Skip if resurrected recently (within 7 days)
    const lastAttempt = feed.lastResurrectionAttempt || 0;
    const daysSinceAttempt = (Date.now() - lastAttempt) / (1000 * 60 * 60 * 24);
    if (daysSinceAttempt < 7) {
      console.log(`Skipping ${feedId}: attempted ${Math.floor(daysSinceAttempt)} days ago`);
      continue;
    }

    try {
      const result = await handleResurrectFeed(feedId, 'system');

      if (result.success) {
        console.log(`✅ Resurrected ${feedId}: ${result.message}`);
        successCount++;
      } else {
        console.log(`❌ Failed to resurrect ${feedId}: ${result.message}`);
        failCount++;
      }
    } catch (err) {
      console.error(`Error resurrecting ${feedId}:`, err);
      failCount++;
    }
  }

  console.log(`Resurrection complete: ${successCount} revived, ${failCount} failed`);
}

/**
 * Lambda handler for scheduled tasks
 */
export async function handler(event: ScheduledEvent): Promise<void> {
  console.log('Scheduled event:', JSON.stringify(event, null, 2));

  const taskName = event.detail?.taskName || 'unknown';

  try {
    switch (taskName) {
      case 'fetch-feeds':
        await fetchAllFeeds();
        break;

      case 'health-check':
        await checkAllFeedsHealth();
        break;

      case 'resurrect-feeds':
        await resurrectDeadFeeds();
        break;

      default:
        console.error(`Unknown task: ${taskName}`);
    }
  } catch (err) {
    console.error('Task failed:', err);
    throw err;
  }
}
