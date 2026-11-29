/**
 * Digest Generation Handlers
 */

import {
  getUserProfile,
  getUnreadItems,
  getFeedMetadata,
  updateItem,
  putItem,
} from '../lib/dynamodb.js';
import { flagSuspiciousContent, sanitizeText } from '../lib/prompt-injection.js';

interface UserInterests {
  keywords: string[];
  topics?: string[];
  excludeKeywords?: string[];
}

/**
 * Calculate relevance score for an item
 */
function calculateRelevanceScore(
  item: any,
  interests: UserInterests,
  feedMeta: any
): number {
  let score = 0;
  const text = `${item.title} ${item.summary}`.toLowerCase();

  // Keyword matches
  if (interests.keywords) {
    for (const keyword of interests.keywords) {
      if (text.includes(keyword.toLowerCase())) {
        score += 10;
      }
    }
  }

  // Topic matches
  if (interests.topics && feedMeta.topics) {
    for (const topic of interests.topics) {
      if (feedMeta.topics.includes(topic)) {
        score += 5;
      }
    }
  }

  // Exclusions (hard filter)
  if (interests.excludeKeywords) {
    for (const keyword of interests.excludeKeywords) {
      if (text.includes(keyword.toLowerCase())) {
        return -Infinity;
      }
    }
  }

  return score;
}

/**
 * Explain why an item was selected
 */
function explainScore(
  item: any,
  interests: UserInterests,
  feedMeta: any
): string {
  const reasons: string[] = [];
  const text = `${item.title} ${item.summary}`.toLowerCase();

  if (interests.keywords) {
    for (const keyword of interests.keywords) {
      if (text.includes(keyword.toLowerCase())) {
        reasons.push(`matches keyword "${keyword}"`);
      }
    }
  }

  if (interests.topics && feedMeta.topics) {
    for (const topic of interests.topics) {
      if (feedMeta.topics.includes(topic)) {
        reasons.push(`from ${topic} feed`);
      }
    }
  }

  return reasons.length > 0 ? reasons.join(', ') : 'subscribed feed';
}

/**
 * Estimate tokens in an object (rough approximation)
 */
function estimateTokens(obj: any): number {
  const str = JSON.stringify(obj);
  return Math.ceil(str.length / 4); // Rough estimate: 1 token ≈ 4 characters
}

/**
 * get_digest tool
 */
export async function handleGetDigest(
  userId: string,
  options: {
    since?: number;
    limit?: number;
    budget_tokens?: number;
  } = {}
) {
  const { since, limit = 20, budget_tokens = 2000 } = options;

  // Get user profile for interests
  const profile = await getUserProfile(userId);
  if (!profile) {
    throw new Error('User not found');
  }

  const interests: UserInterests = {
    keywords: profile.interests || [],
  };

  // Get unread items
  const items = await getUnreadItems(userId, since);

  // Score and sort items
  const scoredItems = [];

  for (const item of items) {
    const feedId = item.PK.replace('FEED#', '');
    const feedMeta = await getFeedMetadata(feedId);

    if (!feedMeta) continue;

    const score = calculateRelevanceScore(item, interests, feedMeta);
    if (score <= 0) continue; // Filter out excluded items

    const reason = explainScore(item, interests, feedMeta);

    scoredItems.push({
      item,
      feedMeta,
      score,
      reason,
    });
  }

  // Sort by score (highest first)
  scoredItems.sort((a, b) => b.score - a.score);

  // Fit within token budget
  const result: any[] = [];
  let usedTokens = 0;

  for (const { item, feedMeta, score, reason } of scoredItems) {
    // Flag suspicious content
    const flags = flagSuspiciousContent(item.title, item.summary);

    const digestItem = {
      title: sanitizeText(item.title, 200),
      summary: sanitizeText(item.summary, 500),
      link: item.link,
      source: feedMeta.title,
      published: item.published,
      publishedDate: new Date(item.published).toISOString(),
      reason,
      flags,
      _note:
        flags.length > 0
          ? '⚠️ This content may contain adversarial text or spam'
          : undefined,
    };

    const itemTokens = estimateTokens(digestItem);

    if (usedTokens + itemTokens > budget_tokens) {
      break; // Budget exhausted
    }

    result.push(digestItem);
    usedTokens += itemTokens;

    if (result.length >= limit) {
      break; // Hit count limit
    }
  }

  // Mark items as read (update lastReadPosition for each feed)
  const feedsToUpdate = new Map<string, string>();

  for (const digestItem of result) {
    for (const { item } of scoredItems) {
      if (item.link === digestItem.link) {
        const feedId = item.PK.replace('FEED#', '');
        const currentMax = feedsToUpdate.get(feedId);
        if (!currentMax || item.SK > currentMax) {
          feedsToUpdate.set(feedId, item.SK);
        }
      }
    }
  }

  for (const [feedId, lastReadSK] of feedsToUpdate) {
    await updateItem(`USER#${userId}`, `SUB#${feedId}`, {
      lastReadPosition: lastReadSK,
    });
  }

  return {
    articles: result,
    total_unread: items.length,
    shown: result.length,
    tokens_used: usedTokens,
    budget_tokens,
  };
}

/**
 * set_interests tool
 */
export async function handleSetInterests(userId: string, keywords: string[]) {
  const profile = await getUserProfile(userId);
  if (!profile) {
    throw new Error('User not found');
  }

  await updateItem(`USER#${userId}`, 'PROFILE', {
    interests: keywords,
  });

  return {
    interests: keywords,
    message: 'Interests updated successfully',
  };
}

/**
 * get_interests tool
 */
export async function handleGetInterests(userId: string) {
  const profile = await getUserProfile(userId);
  if (!profile) {
    throw new Error('User not found');
  }

  return {
    interests: profile.interests || [],
  };
}
