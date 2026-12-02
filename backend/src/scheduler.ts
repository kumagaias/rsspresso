/**
 * Scheduler Lambda Function
 * Handles periodic tasks:
 * - Fetch feeds (hourly)
 * - Health check (daily)
 * - Resurrect feeds (daily)
 */
import type { Context, EventBridgeEvent } from 'aws-lambda';
import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand, DeleteCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { fetchFeed } from './lib/feed-discovery.js';
import { collectScheduled } from './collect-scheduled.js';
import { summaryPolicyForItem } from './lib/cache-policy.js';
const dynamodb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.DYNAMODB_TABLE || 'rsspresso-prd';
interface SchedulerEvent {
  taskName: 'fetch-feeds' | 'health-check' | 'resurrect-feeds' | 'collect-feeds';
}

/**
 * Fetch all feeds from catalog
 */
async function fetchFeeds(context: Context) {
  console.log('🔄 Starting feed fetch...');

  let successCount = 0;
  let errorCount = 0;
  let newItemsCount = 0;

  try {
    // Reserve part of each run for stale feeds so they can recover naturally.
    const results = await Promise.all(['healthy', 'stale', 'revived'].map(status => dynamodb.send(new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: 'GSI3-StatusIndex',
      KeyConditionExpression: 'StatusPK = :statusPK',
      ExpressionAttributeValues: { ':statusPK': `STATUS#${status}` },
      Limit: 50,
    }))));

    const feeds = results.flatMap(result => result.Items || []).filter(item => typeof item.feedId === 'string');
    const seen = new Set<string>();
    const uniqueFeeds = feeds.filter(item => {
      if (seen.has(item.feedId)) return false;
      seen.add(item.feedId);
      return true;
    });
    console.log(`📦 Found ${feeds.length} feeds to fetch`);

    for (const feedMeta of uniqueFeeds) {
      if (context.getRemainingTimeInMillis() < 30_000) break;
      try {
        const feedId = feedMeta.feedId; // Use feedId field directly from GSI3
        const feedUrl = feedMeta.url;

        console.log(`📡 Fetching: ${feedUrl}`);

        // Fetch feed content
        const feed = await fetchFeed(feedUrl);

        // Get latest stored item timestamp for deduplication
        const latestItem = await dynamodb.send(new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
          ExpressionAttributeValues: {
            ':pk': `FEED#${feedId}`,
            ':sk': 'ITEM#',
          },
          ScanIndexForward: false, // Descending order (newest first)
          Limit: 1,
        }));

        const latestTimestamp = latestItem.Items?.[0]?.pubDate || 0;

        // Legacy undated entries used the fetch time in their sort key.
        const knownLinks = new Set<string>();
        const undatedLinks = new Set(feed.items.slice(0, 50).filter(item => !item.published).map(item => item.link));
        let cursor: Record<string, unknown> | undefined;
        while (undatedLinks.size > 0) {
          const page = await dynamodb.send(new QueryCommand({
            TableName: TABLE_NAME,
            KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
            ExpressionAttributeValues: { ':pk': `FEED#${feedId}`, ':sk': 'ITEM#' },
            ProjectionExpression: 'link',
            ExclusiveStartKey: cursor,
          }));
          for (const entry of page.Items || []) {
            if (typeof entry.link === 'string' && undatedLinks.has(entry.link)) {
              knownLinks.add(entry.link);
              undatedLinks.delete(entry.link);
            }
          }
          cursor = page.LastEvaluatedKey;
          if (!cursor) break;
        }

        // Filter and process new items only
        const items = feed.items.slice(0, 50);
        let newItems = 0;
        let latestItemAt = Math.max(latestTimestamp, feedMeta.lastItemAt || 0);

        for (const item of items) {
          const itemTimestamp = item.published || 0;
          if (!itemTimestamp && knownLinks.has(item.link)) continue;

          // A stable digest avoids collisions between URLs sharing a prefix.
          const itemHash = createHash('sha256').update(item.link || item.title || '').digest('hex').slice(0, 24);
          const itemId = `ITEM#${itemTimestamp}#${itemHash}`;

          // The previous writer used a base64 prefix for dated entries.
          if (itemTimestamp) {
            const legacyHash = Buffer.from(item.link || item.title || '').toString('base64').substring(0, 16);
            const legacy = await dynamodb.send(new GetCommand({
              TableName: TABLE_NAME,
              Key: { PK: `FEED#${feedId}`, SK: `ITEM#${itemTimestamp}#${legacyHash}` },
            }));
            if (legacy.Item && legacy.Item.link === item.link) continue;
          }

          try {
            // Store new item with conditional write (prevent duplicates)
            await dynamodb.send(new UpdateCommand({
              TableName: TABLE_NAME,
              Key: {
                PK: `FEED#${feedId}`,
                SK: itemId,
              },
              UpdateExpression: 'SET title = :title, link = :link, summary = :summary, pubDate = :pubDate, published = :pubDate, #ttl = :ttl, createdAt = if_not_exists(createdAt, :createdAt)',
              ConditionExpression: 'attribute_not_exists(PK)', // Only insert if doesn't exist
              ExpressionAttributeNames: {
                '#ttl': 'ttl',
              },
              ExpressionAttributeValues: {
                ':title': item.title || '',
                ':link': item.link || '',
                ':summary': summaryPolicyForItem(feedMeta, item.link) ? item.summary || '' : '',
                ':pubDate': itemTimestamp,
                ':ttl': Math.floor((Date.now() + 60 * 24 * 60 * 60 * 1000) / 1000), // 60 days TTL
                ':createdAt': Date.now(),
              },
            }));

            newItems++;
            if (itemTimestamp > latestItemAt) {
              latestItemAt = itemTimestamp;
            }
          } catch (error: any) {
            if (error.name === 'ConditionalCheckFailedException') {
              // Item already exists, skip
              continue;
            }
            throw error;
          }
        }

        // Update feed metadata with latest fetch info
        await dynamodb.send(new UpdateCommand({
          TableName: TABLE_NAME,
          Key: {
            PK: `FEED#${feedId}`,
            SK: 'META',
          },
          UpdateExpression: 'SET lastFetchAt = :lastFetchAt, itemCount = :itemCount, lastItemAt = :lastItemAt, fetchErrorCount = :zero, feedId = :feedId, StatusPK = :status, TimeSK = :time',
          ExpressionAttributeValues: {
            ':lastFetchAt': Date.now(),
            ':itemCount': (feedMeta.itemCount || 0) + newItems,
            ':lastItemAt': latestItemAt,
            ':zero': 0,
            ':feedId': feedId,
            ':status': `STATUS#${feedMeta.status || 'healthy'}`,
            ':time': `TIME#${Date.now()}#${feedId}`,
          },
        }));

        successCount++;
        newItemsCount += newItems;

        console.log(`✅ ${feedUrl}: ${newItems} new items`);

      } catch (error: any) {
        console.error(`❌ Failed to fetch feed ${feedMeta.url}:`, error.message);
        errorCount++;

        // Update error count
        const feedId = feedMeta.feedId;
        await dynamodb.send(new UpdateCommand({
          TableName: TABLE_NAME,
          Key: {
            PK: `FEED#${feedId}`,
            SK: 'META',
          },
          UpdateExpression: 'SET fetchErrorCount = if_not_exists(fetchErrorCount, :zero) + :one, feedId = :feedId, StatusPK = :status, TimeSK = :time',
          ExpressionAttributeValues: {
            ':zero': 0,
            ':one': 1,
            ':feedId': feedId,
            ':status': `STATUS#${feedMeta.status || 'healthy'}`,
            ':time': `TIME#${Date.now()}#${feedId}`,
          },
        }));
      }

      // Old status index records are separate from the canonical feed metadata.
      // Remove each only after its replacement index entry has been written.
      if (typeof feedMeta.PK === 'string' && feedMeta.PK.startsWith('STATUS#')) {
        await dynamodb.send(new DeleteCommand({
          TableName: TABLE_NAME,
          Key: { PK: feedMeta.PK, SK: feedMeta.SK },
        }));
      }

      // Rate limiting: wait 1 second between fetches
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log(`✅ Fetch complete: ${successCount}/${feeds.length} feeds, ${newItemsCount} new items, ${errorCount} errors`);

    return {
      success: true,
      feedsProcessed: feeds.length,
      successCount,
      errorCount,
      newItemsCount,
    };

  } catch (error: any) {
    console.error('❌ Fetch feeds error:', error);
    throw error;
  }
}

/**
 * Health check for all feeds
 *
 * Status criteria:
 * - healthy: Last item within 30 days, fetch errors < 3
 * - stale: Last item 30-60 days ago, or fetch errors 3-5
 * - failing: Last item 60-90 days ago, or fetch errors 6-10
 * - dead: Last item > 90 days ago, or fetch errors > 10
 */
async function healthCheck(context: Context) {
  console.log('🏥 Starting health check...');

  try {
    // Query all feeds (all statuses)
    const statuses = ['healthy', 'stale', 'failing', 'dead', 'revived'];
    const allFeeds: any[] = [];

    for (const status of statuses) {
      let cursor: Record<string, unknown> | undefined;
      do {
        const result = await dynamodb.send(new QueryCommand({
          TableName: TABLE_NAME,
          IndexName: 'GSI3-StatusIndex',
          KeyConditionExpression: 'StatusPK = :statusPK',
          ExpressionAttributeValues: { ':statusPK': `STATUS#${status}` },
          ExclusiveStartKey: cursor,
        }));
        allFeeds.push(...(result.Items || []));
        cursor = result.LastEvaluatedKey;
      } while (cursor);
    }

    const canonicalFeeds = new Map<string, any>();
    for (const entry of allFeeds) {
      if (typeof entry.feedId !== 'string' || canonicalFeeds.has(entry.feedId)) continue;
      const result = await dynamodb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: `FEED#${entry.feedId}`, SK: 'META' } }));
      if (result.Item) canonicalFeeds.set(entry.feedId, result.Item);
    }
    allFeeds.splice(0, allFeeds.length, ...canonicalFeeds.values());
    allFeeds.sort((a, b) => (a.healthCheckedAt || 0) - (b.healthCheckedAt || 0));

    const statusCount = {
      healthy: 0,
      stale: 0,
      failing: 0,
      dead: 0,
    };

    const checkedFeeds = new Set<string>();
    for (const feedMeta of allFeeds) {
      if (context.getRemainingTimeInMillis() < 30_000) break;
      const feedId = feedMeta.feedId; // Use feedId field directly
      if (typeof feedId !== 'string' || checkedFeeds.has(feedId)) continue;
      checkedFeeds.add(feedId);
      const canonical = await dynamodb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: `FEED#${feedId}`, SK: 'META' } }));
      if (!canonical.Item) continue;
      Object.assign(feedMeta, canonical.Item);
      const lastItemAt = feedMeta.lastItemAt || 0;
      const fetchErrorCount = feedMeta.fetchErrorCount || 0;
      const now = Date.now();
      const daysSinceLastItem = lastItemAt ? (now - lastItemAt) / (1000 * 60 * 60 * 24) : 0;

      let newStatus = 'healthy';

      // Determine status based on last item age and error count
      if (daysSinceLastItem > 90 || fetchErrorCount > 10) {
        newStatus = 'dead';
      } else if (daysSinceLastItem > 60 || fetchErrorCount >= 6) {
        newStatus = 'failing';
      } else if (daysSinceLastItem > 30 || fetchErrorCount >= 3) {
        newStatus = 'stale';
      } else {
        newStatus = 'healthy';
      }

      statusCount[newStatus as keyof typeof statusCount]++;

      // Record every check so a timed-out run resumes with the oldest work.
      {
        console.log(`📊 ${feedMeta.title}: ${feedMeta.status} → ${newStatus} (${Math.floor(daysSinceLastItem)}d, ${fetchErrorCount} errors)`);

        await dynamodb.send(new UpdateCommand({
          TableName: TABLE_NAME,
          Key: {
            PK: `FEED#${feedId}`,
            SK: 'META',
          },
          UpdateExpression: 'SET #status = :status, StatusPK = :statusPK, updatedAt = :updatedAt, healthCheckedAt = :updatedAt',
          ExpressionAttributeNames: {
            '#status': 'status',
          },
          ExpressionAttributeValues: {
            ':status': newStatus,
            ':statusPK': `STATUS#${newStatus}`,
            ':updatedAt': Date.now(),
          },
        }));
      }
    }

    console.log(`✅ Health check complete: ${statusCount.healthy} healthy, ${statusCount.stale} stale, ${statusCount.failing} failing, ${statusCount.dead} dead`);

    return {
      success: true,
      feedsChecked: allFeeds.length,
      ...statusCount,
    };

  } catch (error: any) {
    console.error('❌ Health check error:', error);
    throw error;
  }
}

/**
 * Resurrect dead/failing feeds
 *
 * Attempts to recover feeds marked as failing or dead by:
 * - Resetting error count if feed has recent items
 * - Marking truly dead feeds for manual review
 */
async function resurrectFeeds(context: Context) {
  console.log('⚡ Starting feed resurrection...');

  try {
    // Query failing and dead feeds
    const statuses = ['failing', 'dead'];
    const problemFeeds: any[] = [];

    for (const status of statuses) {
      let cursor: Record<string, unknown> | undefined;
      do {
        const result = await dynamodb.send(new QueryCommand({
          TableName: TABLE_NAME,
          IndexName: 'GSI3-StatusIndex',
          KeyConditionExpression: 'StatusPK = :statusPK',
          ExpressionAttributeValues: { ':statusPK': `STATUS#${status}` },
          ExclusiveStartKey: cursor,
        }));
        problemFeeds.push(...(result.Items || []));
        cursor = result.LastEvaluatedKey;
      } while (cursor);
    }

    const canonicalFeeds = new Map<string, any>();
    for (const entry of problemFeeds) {
      if (typeof entry.feedId !== 'string' || canonicalFeeds.has(entry.feedId)) continue;
      const result = await dynamodb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: `FEED#${entry.feedId}`, SK: 'META' } }));
      if (result.Item && ['failing', 'dead'].includes(result.Item.status)) canonicalFeeds.set(entry.feedId, result.Item);
    }
    problemFeeds.splice(0, problemFeeds.length, ...canonicalFeeds.values());
    problemFeeds.sort((a, b) => (a.resurrectionCheckedAt || 0) - (b.resurrectionCheckedAt || 0));

    let resurrectedCount = 0;
    let permanentlyDeadCount = 0;

    const checkedFeeds = new Set<string>();
    for (const feedMeta of problemFeeds) {
      if (context.getRemainingTimeInMillis() < 30_000) break;
      const feedId = feedMeta.feedId; // Use feedId field directly
      if (typeof feedId !== 'string' || checkedFeeds.has(feedId)) continue;
      checkedFeeds.add(feedId);
      const canonical = await dynamodb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: `FEED#${feedId}`, SK: 'META' } }));
      if (!canonical.Item || !['failing', 'dead'].includes(canonical.Item.status)) continue;
      Object.assign(feedMeta, canonical.Item);
      const feedUrl = feedMeta.url;

      try {
        console.log(`🔄 Attempting to resurrect: ${feedUrl}`);

        // Try fetching the feed
        const feed = await fetchFeed(feedUrl);

        // If successful, reset error count and mark as healthy
        if (feed.items.length > 0) {
          await dynamodb.send(new UpdateCommand({
            TableName: TABLE_NAME,
            Key: {
              PK: `FEED#${feedId}`,
              SK: 'META',
            },
            UpdateExpression: 'SET #status = :status, StatusPK = :statusPK, fetchErrorCount = :zero, updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
            },
            ExpressionAttributeValues: {
              ':status': 'healthy',
              ':statusPK': 'STATUS#healthy',
              ':zero': 0,
              ':updatedAt': Date.now(),
            },
          }));

          resurrectedCount++;
          console.log(`✅ Resurrected: ${feedUrl}`);
        }

      } catch (error: any) {
        console.error(`❌ Failed to resurrect ${feedUrl}:`, error.message);

        // If permanently dead (> 180 days), mark for review
        const lastItemAt = feedMeta.lastItemAt || 0;
        const daysSinceLastItem = lastItemAt ? (Date.now() - lastItemAt) / (1000 * 60 * 60 * 24) : 0;

        if (daysSinceLastItem > 180) {
          permanentlyDeadCount++;
          console.log(`💀 Permanently dead: ${feedUrl} (${Math.floor(daysSinceLastItem)} days)`);
        }
      }

      await dynamodb.send(new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: `FEED#${feedId}`, SK: 'META' },
        UpdateExpression: 'SET resurrectionCheckedAt = :now',
        ExpressionAttributeValues: { ':now': Date.now() },
      }));

      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log(`✅ Resurrection complete: ${resurrectedCount} resurrected, ${permanentlyDeadCount} permanently dead`);

    return {
      success: true,
      feedsChecked: problemFeeds.length,
      resurrectedCount,
      permanentlyDeadCount,
    };

  } catch (error: any) {
    console.error('❌ Resurrection error:', error);
    throw error;
  }
}

/**
 * Lambda handler
 */
export async function handler(event: EventBridgeEvent<string, SchedulerEvent>, context: Context): Promise<any> {
  console.log('Event:', JSON.stringify(event, null, 2));

  const taskName = event.detail?.taskName;

  if (!taskName) {
    throw new Error('Missing taskName in event');
  }

  try {
    switch (taskName) {
      case 'collect-feeds':
        return await collectScheduled(context);
      case 'fetch-feeds':
        return await fetchFeeds(context);

      case 'health-check':
        return await healthCheck(context);

      case 'resurrect-feeds':
        return await resurrectFeeds(context);

      default:
        throw new Error(`Unknown task: ${taskName}`);
    }
  } catch (error: any) {
    console.error('Handler error:', error);
    throw error;
  }
}
