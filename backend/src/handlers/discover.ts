/**
 * Feed Discovery Handlers
 */

import { discoverFeeds, fetchFeed } from '../lib/feed-discovery.js';
import { createHash } from 'node:crypto';
import { detectLanguage, extractTopics } from '../lib/feed-parser.js';
import { normalizeURL } from '../lib/ssrf.js';
import { saveFeedToCatalog } from '../lib/feed-catalog.js';
import {
  getItem,
  getFeedMetadata,
  putItem,
  updateItem,
} from '../lib/dynamodb.js';
import { consumeRateLimit } from '../lib/rateLimit.js';

export class FeedInputError extends Error {
  constructor() {
    super('The URL did not return a valid RSS or Atom feed');
    this.name = 'FeedInputError';
  }
}

/**
 * discover_feeds tool
 */
export async function handleDiscoverFeeds(url: string, userId: string) {
  // Admin bypass: skip quota check for admin users
  const isAdmin = userId === process.env.ADMIN_USER_ID;

  if (!isAdmin) {
    // Check quota for regular users
    const quota = await consumeRateLimit('discover_daily', userId, 50, 24 * 60 * 60 * 1000);
    if (!quota.allowed) {
      throw new Error('Daily discovery quota exceeded. Try again tomorrow.');
    }
  }

  const feeds = await discoverFeeds(url);

  return {
    feeds: feeds.map(f => ({
      url: f.url,
      title: f.title,
      type: f.type,
      valid: f.valid,
      error: f.error,
    })),
    total: feeds.length,
  };
}

/**
 * submit_feed tool
 */
export async function handleSubmitFeed(
  url: string,
  topics: string[],
  userId: string
) {
  // Admin bypass: skip quota check for admin users
  const isAdmin = userId === process.env.ADMIN_USER_ID;

  if (!isAdmin) {
    // Check quota for regular users
    const quota = await consumeRateLimit('submit_daily', userId, 10, 24 * 60 * 60 * 1000);
    if (!quota.allowed) {
      throw new Error('Daily submission quota exceeded. Try again tomorrow.');
    }
  }

  const feed = await fetchFeed(url);
  const autoTopics = extractTopics(feed);
  const saved = await saveFeedToCatalog(url, feed, topics.length > 0 ? topics : autoTopics);

  return {
    ...saved,
    language: detectLanguage(feed),
    message: saved.existing ? 'Feed already exists in catalog' : 'Feed added to catalog',
  };
}

export async function handlePublicAddFeed(url: string, topics: string[]) {
  const normalizedUrl = normalizeURL(url);
  let feed;
  try {
    feed = await fetchFeed(normalizedUrl);
  } catch {
    throw new FeedInputError();
  }
  return saveFeedToCatalog(normalizedUrl, feed, topics);
}

/**
 * subscribe tool
 */
export async function handleSubscribe(feedIdOrUrl: string, userId: string) {
  let feedId = feedIdOrUrl;

  // If URL provided, look up feedId
  if (feedIdOrUrl.startsWith('http')) {
    const normalizedUrl = normalizeURL(feedIdOrUrl);
    const urlHash = createHash('sha256').update(normalizedUrl).digest('hex');
    const urlMapping = await getItem(`URL#${urlHash}`, 'FEED');

    if (!urlMapping) {
      throw new Error('Feed not found in catalog. Try using submit_feed first.');
    }

    feedId = urlMapping.feedId;
  }

  // Check if feed exists
  const feed = await getFeedMetadata(feedId);
  if (!feed) {
    throw new Error('Feed not found');
  }

  // Check if already subscribed
  const existing = await getItem(`USER#${userId}`, `SUB#${feedId}`);
  if (existing) {
    return {
      feedId,
      title: feed.title,
      message: 'Already subscribed to this feed',
      alreadySubscribed: true,
    };
  }

  // Create subscription
  await putItem({
    PK: `USER#${userId}`,
    SK: `SUB#${feedId}`,
    subscribedAt: Date.now(),
  });

  // Increment subscriber count
  await updateItem(`FEED#${feedId}`, 'META', {
    subscriberCount: feed.subscriberCount + 1,
  });

  return {
    feedId,
    title: feed.title,
    url: feed.url,
    message: 'Successfully subscribed',
    alreadySubscribed: false,
  };
}

/**
 * unsubscribe tool
 */
export async function handleUnsubscribe(feedIdOrUrl: string, userId: string) {
  let feedId = feedIdOrUrl;

  // If URL provided, look up feedId
  if (feedIdOrUrl.startsWith('http')) {
    const normalizedUrl = normalizeURL(feedIdOrUrl);
    const urlHash = createHash('sha256').update(normalizedUrl).digest('hex');
    const urlMapping = await getItem(`URL#${urlHash}`, 'FEED');

    if (!urlMapping) {
      throw new Error('Feed not found');
    }

    feedId = urlMapping.feedId;
  }

  // Check if subscribed
  const sub = await getItem(`USER#${userId}`, `SUB#${feedId}`);
  if (!sub) {
    return {
      feedId,
      message: 'Not subscribed to this feed',
      wasSubscribed: false,
    };
  }

  // Delete subscription
  await deleteItem(`USER#${userId}`, `SUB#${feedId}`);

  // Decrement subscriber count
  const feed = await getFeedMetadata(feedId);
  if (feed) {
    await updateItem(`FEED#${feedId}`, 'META', {
      subscriberCount: Math.max(0, feed.subscriberCount - 1),
    });
  }

  return {
    feedId,
    message: 'Successfully unsubscribed',
    wasSubscribed: true,
  };
}

/**
 * list_subscriptions tool
 */
export async function handleListSubscriptions(userId: string) {
  const items = await queryItems(
    'PK = :pk AND begins_with(SK, :sk)',
    { ':pk': `USER#${userId}`, ':sk': 'SUB#' }
  );

  const subscriptions = [];

  for (const sub of items) {
    const feedId = sub.SK.replace('SUB#', '');
    const feed = await getFeedMetadata(feedId);

    if (feed) {
      subscriptions.push({
        feedId,
        title: feed.title,
        url: feed.url,
        status: feed.status,
        lastItemAt: feed.lastItemAt,
        subscribedAt: sub.subscribedAt,
      });
    }
  }

  return {
    subscriptions,
    total: subscriptions.length,
  };
}

// Re-export helpers
import { deleteItem, queryItems } from '../lib/dynamodb.js';
