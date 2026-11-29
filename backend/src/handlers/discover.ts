/**
 * Feed Discovery Handlers
 */

import { discoverFeeds, fetchFeed } from '../lib/feed-discovery.js';
import { detectLanguage, extractTopics } from '../lib/feed-parser.js';
import { normalizeURL } from '../lib/ssrf.js';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import {
  getFeedMetadata,
  createFeedMetadata,
  getItem,
  putItem,
  updateItem,
} from '../lib/dynamodb.js';
import { checkQuota, incrementQuota } from '../lib/auth.js';

/**
 * discover_feeds tool
 */
export async function handleDiscoverFeeds(url: string, userId: string) {
  // Check quota
  const quota = await checkQuota(userId, 'discover');
  if (!quota.allowed) {
    throw new Error('Daily discovery quota exceeded. Try again tomorrow.');
  }

  await incrementQuota(userId, 'discover');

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
  // Check quota
  const quota = await checkQuota(userId, 'submit');
  if (!quota.allowed) {
    throw new Error('Daily submission quota exceeded. Try again tomorrow.');
  }

  await incrementQuota(userId, 'submit');

  // Fetch and validate feed
  const feed = await fetchFeed(url);

  // Normalize URL
  const normalizedUrl = normalizeURL(url);
  const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex');

  // Check if feed already exists
  const existing = await getItem(`URL#${urlHash}`, 'FEED');
  if (existing) {
    return {
      feedId: existing.feedId,
      message: 'Feed already exists in catalog',
      existing: true,
    };
  }

  // Create new feed
  const feedId = uuidv4();

  // Auto-detect language and topics if not provided
  const lang = detectLanguage(feed);
  const autoTopics = extractTopics(feed);
  const finalTopics = topics.length > 0 ? topics : autoTopics;

  // Create feed metadata
  await createFeedMetadata(feedId, {
    url: normalizedUrl,
    siteUrl: feed.link,
    title: feed.title,
    type: 'discovered',
    topics: finalTopics,
    lang,
    status: 'healthy',
    subscriberCount: 0,
    lastFetched: Date.now(),
    lastItemAt: feed.items[0]?.published || Date.now(),
    failCount: 0,
    flags: [],
  });

  // Create URL mapping
  await putItem({
    PK: `URL#${urlHash}`,
    SK: 'FEED',
    feedId,
    url: normalizedUrl,
  });

  // Create topic indexes
  for (const topic of finalTopics) {
    await putItem({
      PK: `TOPIC#${topic}`,
      SK: `FEED#100#${feedId}`, // Health score 100 for new feeds
      TopicPK: `TOPIC#${topic}`, // For GSI2
      HealthSK: `HEALTH#100#${feedId}`, // For GSI2
      feedId,
      title: feed.title,
      subscriberCount: 0,
    });
  }

  // Create status index
  await putItem({
    PK: 'STATUS#healthy',
    SK: `FEED#${Date.now()}#${feedId}`,
    StatusPK: 'STATUS#healthy', // For GSI3
    TimeSK: `TIME#${Date.now()}#${feedId}`, // For GSI3
    feedId,
    title: feed.title,
    url: normalizedUrl,
  });

  return {
    feedId,
    title: feed.title,
    topics: finalTopics,
    language: lang,
    message: 'Feed added to catalog',
    existing: false,
  };
}

/**
 * subscribe tool
 */
export async function handleSubscribe(feedIdOrUrl: string, userId: string) {
  let feedId = feedIdOrUrl;

  // If URL provided, look up feedId
  if (feedIdOrUrl.startsWith('http')) {
    const normalizedUrl = normalizeURL(feedIdOrUrl);
    const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex');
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
    const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex');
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
