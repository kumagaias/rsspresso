import { handleSearchCatalog } from './catalog.js';
import { discoverFeeds } from '../lib/feed-discovery.js';
import { createChatPlan } from '../lib/chat-ai.js';

const MAX_FEEDS = 6;

export interface ChatResponse {
  response: string;
  action: 'answer' | 'search' | 'discover';
  feeds: Array<{
    title: string;
    url: string;
    description: string;
    topics: string[];
    verified: boolean;
  }>;
  topics: string[];
}

export async function handleChat(
  message: string,
  language: 'en' | 'ja'
): Promise<ChatResponse> {
  const directUrl = extractUrl(message);
  if (directUrl) {
    const feeds = await discoverAndVerify([directUrl], []);
    return {
      response: feeds.length
        ? language === 'ja'
          ? 'RSS/Atom として確認できたフィードです。追加すると公開カタログに保存されます。'
          : 'These feeds passed RSS/Atom validation. Add one to save it in the public catalog.'
        : language === 'ja'
          ? 'このサイトから有効な RSS/Atom フィードを確認できませんでした。別の URL を試してください。'
          : 'I could not verify an RSS or Atom feed at that site. Try another URL.',
      action: 'discover',
      feeds,
      topics: [],
    };
  }

  const plan = await createChatPlan(message, language);
  const topics = plan.topics;
  const feeds = new Map<string, ChatResponse['feeds'][number]>();

  if (plan.intent === 'search') {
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
        });
      }
    }
  }

  if (plan.intent === 'discover') {
    const discovered = await discoverAndVerify(plan.websiteUrls, topics);
    for (const feed of discovered) {
      if (feeds.size >= MAX_FEEDS) break;
      feeds.set(feed.url, feed);
    }
  }

  let response = plan.reply;
  if (plan.intent === 'search' && feeds.size === 0) {
    response += language === 'ja'
      ? '\n\n新しいフィードを探す場合は「新しいフィードを探して」と聞くか、サイト URL を送ってください。'
      : '\n\nTo find new feeds, ask me to discover sources or send a website URL.';
  } else if (plan.intent === 'discover' && feeds.size > 0) {
    response += language === 'ja'
      ? '\n\nRSS/Atom として確認できた候補です。追加すると公開カタログに保存されます。'
      : '\n\nThese are the candidates that passed RSS/Atom validation. Add one to save it in the public catalog.';
  } else if (plan.intent === 'discover' && feeds.size === 0) {
    response += language === 'ja'
      ? '\n\n有効なフィードを確認できませんでした。サイト URL を指定してみてください。'
      : '\n\nI could not verify a feed. Try providing a publisher website URL.';
  }

  return { response, action: plan.intent, feeds: [...feeds.values()], topics };
}

async function discoverAndVerify(
  websiteUrls: string[],
  topics: string[]
): Promise<ChatResponse['feeds']> {
  const results = await Promise.allSettled(websiteUrls.slice(0, 4).map(url => discoverFeeds(url)));
  const feeds = new Map<string, ChatResponse['feeds'][number]>();

  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const feed of result.value) {
      if (!feed.valid || !feed.url || feeds.size >= MAX_FEEDS) continue;
      feeds.set(feed.url, {
        title: String(feed.title || 'Untitled Feed').slice(0, 200),
        url: feed.url,
        description: String(feed.description || '').slice(0, 500),
        topics,
        verified: true,
      });
    }
  }

  return [...feeds.values()];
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
