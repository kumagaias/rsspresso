import { fetchFeed } from '../lib/feed-discovery.js';
import { sanitizeText } from '../lib/prompt-injection.js';
import type { ChatResponse } from './chat.js';

/** Extract a search term for straightforward article requests without invoking a model. */
export function isArticleRequest(message: string): boolean {
  return /(記事|ニュース|\barticles?\b|\bposts?\b|\bnews\b)/i.test(message);
}

export function articleRequestTopic(message: string): string | null {
  if (!isArticleRequest(message)) return null;
  const cleaned = message.replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b(?:rss|atom|feeds?|articles?|posts?|news|latest|recent|today|about|for|find|show|me|read|the|and|top)\b/gi, ' ')
    .replace(/(?:今日|最新|最近|読むべき|読みたい|ください|教えて|探して|見せて|について|に関する|関連する|関連|向け|記事|ニュース|一覧|\d+\s*件|[のをがはにとで、。！？?！])/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return cleaned.length <= 80 && (cleaned.length >= 2 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cleaned)) ? cleaned : null;
}

/** Fetch recent article metadata from the verified sources; never scrape article pages. */
export async function findChatArticles(feeds: ChatResponse['feeds'], topics: string[], limit = 10, todayInTimeZone?: string) {
  const results = await Promise.allSettled(feeds.slice(0, 12).map(feed => fetchFeed(feed.url)));
  const articles = new Map<string, { title: string; url: string; source: string; published: number | null }>();
  const terms = topics.flatMap(topic => {
    const term = topic.trim().toLocaleLowerCase();
    if (term === 'sre') return ['sre', 'site reliability', 'サイト信頼性'];
    return term.length >= 2 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term) ? [term] : [];
  });
  const dateFormatter = todayInTimeZone ? new Intl.DateTimeFormat('en-CA', { timeZone: todayInTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' }) : null;
  const today = dateFormatter?.format(Date.now());
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    const sourceMatches = terms.some(term => containsTerm(result.value.title.toLocaleLowerCase(), term));
    for (const item of result.value.items.slice(0, 30)) {
      if (!item.link || !item.title || articles.has(item.link)) continue;
      if (dateFormatter && (!item.published || dateFormatter.format(item.published) !== today)) continue;
      const haystack = `${item.title} ${item.summary || ''}`.toLocaleLowerCase();
      if (!terms.length || (!sourceMatches && !terms.some(term => containsTerm(haystack, term)))) continue;
      articles.set(item.link, { title: sanitizeText(item.title, 200), url: item.link, source: sanitizeText(result.value.title, 200), published: item.published || null });
    }
  }
  return [...articles.values()].sort((a, b) => (b.published || 0) - (a.published || 0)).slice(0, limit);
}

function containsTerm(text: string, term: string): boolean {
  if (!/^[a-z0-9]+$/.test(term)) return text.includes(term);
  let index = text.indexOf(term);
  while (index >= 0) {
    const before = text[index - 1] || '';
    const after = text[index + term.length] || '';
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
    index = text.indexOf(term, index + 1);
  }
  return false;
}
