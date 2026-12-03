import { fetchFeed } from '../lib/feed-discovery.js';
import { sanitizeText } from '../lib/prompt-injection.js';
import type { ChatResponse } from './chat.js';

/** Fetch recent article metadata from the verified sources; never scrape article pages. */
export async function findChatArticles(feeds: ChatResponse['feeds'], limit = 10) {
  const results = await Promise.allSettled(feeds.slice(0, 4).map(feed => fetchFeed(feed.url)));
  const articles = new Map<string, { title: string; url: string; source: string; published: number | null }>();
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const item of result.value.items.slice(0, 30)) {
      if (!item.link || !item.title || articles.has(item.link)) continue;
      articles.set(item.link, { title: sanitizeText(item.title, 200), url: item.link, source: sanitizeText(result.value.title, 200), published: item.published || null });
    }
  }
  return [...articles.values()].sort((a, b) => (b.published || 0) - (a.published || 0)).slice(0, limit);
}
