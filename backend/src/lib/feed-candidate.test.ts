import { hasRecentItems, safeCandidate } from './feed-candidate.js';

test('accepts public URLs without embedded credentials', () => {
  expect(safeCandidate('https://example.com/feed?category=tech')).toBe(true);
  expect(safeCandidate('https://example.com/feed?api_key=secret')).toBe(false);
  expect(safeCandidate('https://user:password@example.com/feed')).toBe(false);
});

test('requires an item within the recency window', () => {
  const now = 2_000_000_000_000;
  const feed = { title: 'Example', link: 'https://example.com/', type: 'rss2' as const, items: [
    { title: 'Old', link: 'https://example.com/old', summary: '', published: now - 91 * 86400_000 },
  ] };
  expect(hasRecentItems(feed, now)).toBe(false);
  feed.items.push({ title: 'New', link: 'https://example.com/new', summary: '', published: now - 86400_000 });
  expect(hasRecentItems(feed, now)).toBe(true);
});
