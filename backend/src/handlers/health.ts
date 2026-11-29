/**
 * Feed Health Management Handlers
 * 
 * Features:
 * - Check feed health status
 * - Resurrect dead/failing feeds
 * - Track health history
 */

import { fetchFeed } from '../lib/feed-parser.js';
import {
  getItem,
  putItem,
  queryItems,
  updateItem,
} from '../lib/dynamodb.js';
import { discoverFeeds } from '../lib/feed-discovery.js';

/**
 * Feed health status
 */
export type FeedHealth = 'healthy' | 'stale' | 'failing' | 'dead' | 'revived';

/**
 * Health check result
 */
interface HealthCheckResult {
  feedId: string;
  url: string;
  title: string;
  status: FeedHealth;
  lastFetch?: number;
  lastSuccess?: number;
  consecutiveFailures: number;
  error?: string;
  itemCount?: number;
}

/**
 * Calculate health status based on fetch result and history
 */
function calculateHealth(
  fetchSuccess: boolean,
  lastSuccess?: number,
  consecutiveFailures: number = 0
): FeedHealth {
  if (fetchSuccess) {
    return consecutiveFailures > 0 ? 'revived' : 'healthy';
  }

  const now = Date.now();
  const daysSinceSuccess = lastSuccess
    ? (now - lastSuccess) / (1000 * 60 * 60 * 24)
    : 999;

  if (consecutiveFailures >= 10) {
    return 'dead';
  } else if (consecutiveFailures >= 5) {
    return 'failing';
  } else if (daysSinceSuccess > 30) {
    return 'stale';
  } else {
    return 'healthy';
  }
}

/**
 * Check feed health
 */
export async function handleCheckFeedHealth(
  feedIdOrUrl: string,
  userId: string
): Promise<HealthCheckResult> {
  // Resolve feed ID
  let feedId: string;
  let feedUrl: string;

  if (feedIdOrUrl.startsWith('http://') || feedIdOrUrl.startsWith('https://')) {
    feedUrl = feedIdOrUrl;
    // Hash URL to get feed ID
    const crypto = await import('crypto');
    feedId = crypto.createHash('sha256').update(feedUrl).digest('hex').substring(0, 16);
  } else {
    feedId = feedIdOrUrl;
    // Get feed URL from DB
    const feed = await getItem(`FEED#${feedId}`, 'META');
    if (!feed) {
      throw new Error('Feed not found');
    }
    feedUrl = feed.url;
  }

  // Get feed metadata
  const feed = await getItem(`FEED#${feedId}`, 'META');
  if (!feed) {
    throw new Error('Feed not found');
  }

  // Try to fetch feed
  let fetchSuccess = false;
  let error: string | undefined;
  let itemCount: number | undefined;

  try {
    const result = await fetchFeed(feedUrl);
    fetchSuccess = true;
    itemCount = result.items.length;
  } catch (err: any) {
    fetchSuccess = false;
    error = err.message;
  }

  // Calculate new health status
  const consecutiveFailures = fetchSuccess
    ? 0
    : (feed.consecutiveFailures || 0) + 1;

  const lastSuccess = fetchSuccess ? Date.now() : feed.lastSuccess;
  const status = calculateHealth(fetchSuccess, lastSuccess, consecutiveFailures);

  // Update feed metadata
  await updateItem(
    `FEED#${feedId}`,
    'META',
    {
      lastFetch: Date.now(),
      lastSuccess: fetchSuccess ? Date.now() : feed.lastSuccess,
      consecutiveFailures,
      status,
    }
  );

  // Record health history
  await putItem({
    PK: `FEED#${feedId}`,
    SK: `HEALTH#${Date.now()}`,
    StatusPK: `STATUS#${status}`,
    TimeSK: `TIME#${Date.now()}`,
    success: fetchSuccess,
    error,
    itemCount,
    ttl: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60, // Keep for 90 days
  });

  return {
    feedId,
    url: feedUrl,
    title: feed.title,
    status,
    lastFetch: Date.now(),
    lastSuccess,
    consecutiveFailures,
    error,
    itemCount,
  };
}

/**
 * Resurrection strategies
 */
interface ResurrectionStrategy {
  name: string;
  attempt: (originalUrl: string) => Promise<string | null>;
}

const RESURRECTION_STRATEGIES: ResurrectionStrategy[] = [
  // Strategy 1: Try the original URL again (may have been temporary issue)
  {
    name: 'retry-original',
    attempt: async (url: string) => {
      try {
        await fetchFeed(url);
        return url;
      } catch {
        return null;
      }
    },
  },

  // Strategy 2: Use feed discovery on the site root
  {
    name: 'discover-from-root',
    attempt: async (url: string) => {
      try {
        const urlObj = new URL(url);
        const rootUrl = `${urlObj.protocol}//${urlObj.hostname}`;
        const feeds = await discoverFeeds(rootUrl);
        
        if (feeds.length > 0) {
          // Try the first discovered feed
          await fetchFeed(feeds[0].url);
          return feeds[0].url;
        }
      } catch {
        // Ignore
      }
      return null;
    },
  },

  // Strategy 3: Try common feed paths
  {
    name: 'common-paths',
    attempt: async (url: string) => {
      const urlObj = new URL(url);
      const baseUrl = `${urlObj.protocol}//${urlObj.hostname}`;
      
      const commonPaths = [
        '/feed',
        '/feed.xml',
        '/rss',
        '/rss.xml',
        '/atom.xml',
        '/index.xml',
        '/blog/feed',
        '/blog/rss',
      ];

      for (const path of commonPaths) {
        try {
          const candidateUrl = `${baseUrl}${path}`;
          await fetchFeed(candidateUrl);
          return candidateUrl;
        } catch {
          // Try next path
        }
      }

      return null;
    },
  },

  // Strategy 4: Try with/without www prefix
  {
    name: 'toggle-www',
    attempt: async (url: string) => {
      try {
        const urlObj = new URL(url);
        
        if (urlObj.hostname.startsWith('www.')) {
          // Remove www
          urlObj.hostname = urlObj.hostname.substring(4);
        } else {
          // Add www
          urlObj.hostname = `www.${urlObj.hostname}`;
        }

        const newUrl = urlObj.toString();
        await fetchFeed(newUrl);
        return newUrl;
      } catch {
        return null;
      }
    },
  },

  // Strategy 5: Try HTTPS if HTTP (or vice versa)
  {
    name: 'toggle-protocol',
    attempt: async (url: string) => {
      try {
        const urlObj = new URL(url);
        urlObj.protocol = urlObj.protocol === 'https:' ? 'http:' : 'https:';
        
        const newUrl = urlObj.toString();
        await fetchFeed(newUrl);
        return newUrl;
      } catch {
        return null;
      }
    },
  },
];

/**
 * Attempt to resurrect a dead/failing feed
 */
export async function handleResurrectFeed(
  feedIdOrUrl: string,
  userId: string
): Promise<{
  success: boolean;
  status: FeedHealth;
  originalUrl: string;
  newUrl?: string;
  strategy?: string;
  message: string;
}> {
  // Resolve feed ID
  let feedId: string;
  let feedUrl: string;

  if (feedIdOrUrl.startsWith('http://') || feedIdOrUrl.startsWith('https://')) {
    feedUrl = feedIdOrUrl;
    const crypto = await import('crypto');
    feedId = crypto.createHash('sha256').update(feedUrl).digest('hex').substring(0, 16);
  } else {
    feedId = feedIdOrUrl;
    const feed = await getItem(`FEED#${feedId}`, 'META');
    if (!feed) {
      throw new Error('Feed not found');
    }
    feedUrl = feed.url;
  }

  // Get feed metadata
  const feed = await getItem(`FEED#${feedId}`, 'META');
  if (!feed) {
    throw new Error('Feed not found');
  }

  // Check if feed needs resurrection
  if (feed.status === 'healthy' || feed.status === 'revived') {
    return {
      success: false,
      status: feed.status,
      originalUrl: feedUrl,
      message: `Feed is ${feed.status}, no resurrection needed`,
    };
  }

  // Try resurrection strategies
  for (const strategy of RESURRECTION_STRATEGIES) {
    console.log(`Trying strategy: ${strategy.name}`);
    
    try {
      const newUrl = await strategy.attempt(feedUrl);
      
      if (newUrl) {
        // Success! Update feed with new URL
        const urlChanged = newUrl !== feedUrl;
        
        await updateItem(
          `FEED#${feedId}`,
          'META',
          {
            url: newUrl,
            lastFetch: Date.now(),
            lastSuccess: Date.now(),
            consecutiveFailures: 0,
            status: 'revived',
            resurrectedAt: Date.now(),
            resurrectionStrategy: strategy.name,
            originalUrl: urlChanged ? feedUrl : undefined,
          }
        );

        // Record resurrection event
        await putItem({
          PK: `FEED#${feedId}`,
          SK: `RESURRECTION#${Date.now()}`,
          StatusPK: `STATUS#revived`,
          TimeSK: `TIME#${Date.now()}`,
          strategy: strategy.name,
          originalUrl: feedUrl,
          newUrl,
          urlChanged,
        });

        return {
          success: true,
          status: 'revived',
          originalUrl: feedUrl,
          newUrl: urlChanged ? newUrl : undefined,
          strategy: strategy.name,
          message: urlChanged
            ? `Feed resurrected! Found new URL: ${newUrl}`
            : 'Feed resurrected! Original URL is working again',
        };
      }
    } catch (err) {
      console.log(`Strategy ${strategy.name} failed:`, err);
    }
  }

  // All strategies failed
  await updateItem(
    `FEED#${feedId}`,
    'META',
    {
      lastResurrectionAttempt: Date.now(),
      status: feed.consecutiveFailures >= 10 ? 'dead' : 'failing',
    }
  );

  return {
    success: false,
    status: feed.consecutiveFailures >= 10 ? 'dead' : 'failing',
    originalUrl: feedUrl,
    message: 'All resurrection strategies failed. Feed may be permanently dead.',
  };
}

/**
 * Get feed health history
 */
export async function getFeedHealthHistory(
  feedId: string,
  limit: number = 30
): Promise<any[]> {
  const items = await queryItems(
    'PK = :pk AND begins_with(SK, :sk)',
    {
      ':pk': `FEED#${feedId}`,
      ':sk': 'HEALTH#',
    },
    limit,
    true // descending
  );

  return items.map((item) => ({
    timestamp: parseInt(item.SK.split('#')[1]),
    success: item.success,
    error: item.error,
    itemCount: item.itemCount,
  }));
}
