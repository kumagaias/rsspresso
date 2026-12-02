import type { ParsedFeed } from './feed-parser.js';

export function safeCandidate(value: string): boolean {
  try {
    const url = new URL(value);
    const sensitive = /^(?:access_?token|api_?key|auth|key|partnerkey|password|secret|session|token|xn_auth)$/i;
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      && ![...url.searchParams.keys()].some(key => sensitive.test(key));
  } catch {
    return false;
  }
}

export function hasRecentItems(feed: ParsedFeed, now = Date.now()): boolean {
  return feed.items.some(item => item.published >= now - 90 * 86400_000 && item.published <= now + 86400_000);
}
