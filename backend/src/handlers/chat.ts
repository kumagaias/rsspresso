import { handleSearchCatalog } from './catalog.js';
import { discoverFeeds, type DiscoveredFeed } from '../lib/feed-discovery.js';
import { createChatPlan } from '../lib/chat-ai.js';
import { handlePublicAddFeed } from './discover.js';
import { consumeRateLimit } from '../lib/rateLimit.js';
import { chatMessage } from '../lib/chat-messages.js';
import { articleRequestTopic, findChatArticles, isArticleRequest } from './chat-articles.js';
import type { ChatStage } from '../lib/chat-progress.js';

const MAX_FEEDS = 6;

export interface ChatResponse {
  response: string;
  action: 'answer' | 'search' | 'discover' | 'articles';
  feeds: Array<{
    title: string;
    url: string;
    description: string;
    topics: string[];
    verified: boolean;
    saved: boolean;
  }>;
  topics: string[];
  articles?: Array<{ title: string; url: string; source: string; published: number | null }>;
}

export async function handleChat(
  message: string,
  language: 'en' | 'ja',
  timeZone = 'UTC',
  progress: (stage: ChatStage) => Promise<void> = async () => {}
): Promise<ChatResponse> {
  const articleTopic = articleRequestTopic(message);
  if (isArticleRequest(message)) {
    if (!articleTopic) return { response: chatMessage('articlesMissing', language), action: 'articles', feeds: [], topics: [], articles: [] };
    await progress('catalog');
    const result = await handleSearchCatalog(articleTopic, undefined, 12);
    const candidates: ChatResponse['feeds'] = result.feeds
      .filter(feed => typeof feed.url === 'string')
      .map(feed => ({ title: String(feed.title || ''), url: feed.url, description: String(feed.description || ''), topics: feed.topics, verified: true, saved: true }));
    const today = /今日|本日|\btoday\b/i.test(message) ? timeZone : undefined;
    await progress('articles');
    let articles = await findChatArticles(candidates, [articleTopic], 10, today);
    let topics = [articleTopic];
    if (!articles.length) {
      try {
        await progress('interpret');
        const plan = await createChatPlan(message, language);
        const alternative = plan.topics.find(topic => topic.toLowerCase() !== articleTopic.toLowerCase());
        if (alternative) {
          const fallback = await handleSearchCatalog(alternative, undefined, 100);
          const feeds = fallback.feeds.filter(feed => typeof feed.url === 'string')
            .sort((a, b) => Number(String(b.title).toLocaleLowerCase().includes(alternative.toLocaleLowerCase())) - Number(String(a.title).toLocaleLowerCase().includes(alternative.toLocaleLowerCase())))
            .map(feed => ({ title: String(feed.title || ''), url: feed.url, description: String(feed.description || ''), topics: feed.topics, verified: true, saved: true }));
          articles = await findChatArticles(feeds, [alternative], 10, today);
          topics = [alternative];
        }
        if (!articles.length) {
          await progress('discover');
          const discovered = plan.websiteUrls.length
            ? await discoverAndVerify(plan.websiteUrls, topics, progress)
            : await suggestTopicFeeds(topics[0], language, progress);
          await progress('articles');
          articles = await findChatArticles(discovered, [articleTopic, ...plan.topics], 10, today);
        }
      } catch {
        // Keep the deterministic result when the model is unavailable.
      }
    }
    return { response: chatMessage(articles.length ? 'articlesFound' : 'articlesMissing', language), action: 'articles', feeds: [], topics, articles };
  }
  const directUrl = extractUrl(message);
  if (directUrl) {
    await progress('discover');
    const feeds = await discoverAndVerify([directUrl], [], progress);
    return {
      response: chatMessage(feeds.length ? 'directFound' : 'directMissing', language),
      action: 'discover',
      feeds,
      topics: [],
    };
  }

  await progress('interpret');
  const plan = await createChatPlan(message, language);
  if (plan.intent === 'articles' && /\b(?:rss|atom|feeds?)\b/i.test(message) && !isArticleRequest(message) && plan.topics.length) {
    plan.intent = 'search';
  }
  const topics = plan.topics;
  if (plan.intent === 'articles') {
    await progress('discover');
    const candidates = await discoverAndVerify(plan.websiteUrls, topics, progress);
    await progress('articles');
    const articles = await findChatArticles(candidates, topics);
    return { response: chatMessage(articles.length ? 'articlesFound' : 'articlesMissing', language), action: 'articles', feeds: [], topics, articles };
  }
  const feeds = new Map<string, ChatResponse['feeds'][number]>();
  let foundOutsideCatalog = false;

  if (plan.intent === 'search') {
    await progress('catalog');
    const catalogResults = await Promise.allSettled(
      topics.slice(0, 3).map(topic => handleSearchCatalog(topic, language, 5))
    );
    for (const result of catalogResults) {
      if (result.status !== 'fulfilled') continue;
      for (const feed of result.value.feeds || []) {
        if (typeof feed.url !== 'string' || feeds.size >= MAX_FEEDS) continue;
        feeds.set(feed.url, {
          title: String(feed.title || 'Untitled Feed').slice(0, 200),
          url: feed.url,
          description: String(feed.description || '').slice(0, 500),
          topics: Array.isArray(feed.topics) ? feed.topics.slice(0, 5) : topics,
          verified: true,
          saved: true,
        });
      }
    }
    if (feeds.size === 0 && topics.length) {
      try {
        await progress('discover');
        const suggestions = await suggestTopicFeeds(topics[0], language, progress);
        foundOutsideCatalog = suggestions.length > 0;
        for (const feed of suggestions) feeds.set(feed.url, feed);
      } catch {
        // A catalog search can still complete if discovery is unavailable.
      }
    }
  }

  if (plan.intent === 'discover') {
    await progress('discover');
    const discovered = await discoverAndVerify(plan.websiteUrls, topics, progress);
    for (const feed of discovered) {
      if (feeds.size >= MAX_FEEDS) break;
      feeds.set(feed.url, feed);
    }
  }

  let response = plan.reply;
  if (plan.intent === 'search' && feeds.size === 0) {
    response += `\n\n${chatMessage('searchMissing', language)}`;
  } else if (plan.intent === 'search' && foundOutsideCatalog) {
    response += `\n\n${chatMessage('searchFound', language)}`;
  } else if (plan.intent === 'discover' && feeds.size > 0) {
    response += `\n\n${chatMessage('discoverFound', language)}`;
  } else if (plan.intent === 'discover' && feeds.size === 0) {
    response += `\n\n${chatMessage('discoverMissing', language)}`;
  }

  return { response, action: plan.intent, feeds: [...feeds.values()], topics };
}

export async function suggestTopicFeeds(topic: string, language: 'en' | 'ja', progress: (stage: ChatStage) => Promise<void> = async () => {}): Promise<ChatResponse['feeds']> {
  const plan = await createChatPlan(`Suggest up to four established publisher website homepages about ${topic}, so their RSS feeds can be verified. Put the homepage URLs in websiteUrls.`, language);
  return discoverAndVerify(plan.websiteUrls, [topic], progress);
}

async function discoverAndVerify(
  websiteUrls: string[],
  topics: string[],
  progress: (stage: ChatStage) => Promise<void> = async () => {}
): Promise<ChatResponse['feeds']> {
  const results = await Promise.allSettled(websiteUrls.slice(0, 4).map(url => discoverFeeds(url)));
  const candidates = new Map<string, DiscoveredFeed>();
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const feed of result.value) {
      if (feed.valid && feed.url && candidates.size < MAX_FEEDS) candidates.set(feed.url, feed);
    }
  }
  if (candidates.size) await progress('validate');
  return Promise.all([...candidates.values()].map(async feed => {
      let saved = false;
      try {
        const quota = await consumeRateLimit('auto_add_total', 'all', 500, 60 * 60 * 1000);
        if (quota.allowed) {
          await handlePublicAddFeed(feed.url, topics);
          saved = true;
        }
      } catch {
        // Report an unsaved candidate without claiming registration succeeded.
      }
      return {
        title: String(feed.title || 'Untitled Feed').slice(0, 200),
        url: feed.url,
        description: String(feed.description || '').slice(0, 500),
        topics,
        verified: true,
        saved,
      };
  }));
}

function extractUrl(message: string): string | null {
  const match = message.match(/https?:\/\/[^\s<>"'`]+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[.,;!?)}\]。、]+$/, '');
  if (candidate.length > 2048) return null;

  try {
    const url = new URL(candidate);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
