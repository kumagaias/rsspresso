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
import { summaryPolicyForItem } from '../lib/cache-policy.js';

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
  let score = 1;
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

    const policy = summaryPolicyForItem(feedMeta, String(item.link || ''));
    const safeItem = { ...item, summary: policy ? item.summary || '' : '' };
    const score = calculateRelevanceScore(safeItem, interests, feedMeta);
    if (score <= 0) continue; // Filter out excluded items

    const reason = explainScore(safeItem, interests, feedMeta);

    scoredItems.push({
      item: safeItem,
      feedMeta,
      score,
      reason,
    });
  }

  // Sort by score (highest first)
  scoredItems.sort((a, b) => b.score - a.score);

  // Fit within token budget
  const result: any[] = [];
  const shownItems: typeof scoredItems = [];
  let usedTokens = 0;

  for (const { item, feedMeta, score, reason } of scoredItems) {
    // Flag suspicious content
    const flags = flagSuspiciousContent(item.title, item.summary);

    const digestItem = {
      title: sanitizeText(item.title, 200),
      summary: sanitizeText(item.summary, 500),
      link: item.link,
      source: feedMeta.title,
      ...(item.summary ? { rights: summaryPolicyForItem(feedMeta, item.link) } : {}),
      published: item.published || null,
      publishedDate: item.published ? new Date(item.published).toISOString() : null,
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
    shownItems.push({ item, feedMeta, score, reason });
    usedTokens += itemTokens;

    if (result.length >= limit) {
      break; // Hit count limit
    }
  }

  for (const { item } of shownItems) {
    const feedId = item.PK.replace('FEED#', '');
    await putItem({ PK: `USER#${userId}`, SK: `READ#${feedId}#${item.SK}`, ttl: Math.floor(Date.now() / 1000) + 61 * 86400 });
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
