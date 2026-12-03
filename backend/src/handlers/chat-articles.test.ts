import { articleRequestTopic, findChatArticles } from './chat-articles.js';
import { fetchFeed } from '../lib/feed-discovery.js';

jest.mock('../lib/feed-discovery.js', () => ({ fetchFeed: jest.fn() }));

test('recognizes article requests without a model', () => {
  expect(articleRequestTopic('今日読むべき SRE の記事を10件')).toBe('SRE');
  expect(articleRequestTopic('rss sre 記事を')).toBe('sre');
  expect(articleRequestTopic('sre 向けの記事を')).toBe('sre');
  expect(articleRequestTopic('Show recent Kubernetes articles')).toBe('Kubernetes');
  expect(articleRequestTopic('薬についての記事を')).toBe('薬');
  expect(articleRequestTopic('Find SRE feeds')).toBeNull();
});

test('returns only matching article titles, including SRE expansion', async () => {
  (fetchFeed as jest.Mock).mockResolvedValue({ title: 'Example', items: [
    { title: 'Site Reliability Engineering', link: 'https://example.org/sre', published: 20 },
    { title: 'Unrelated maths news', link: 'https://example.org/maths', published: 30 },
    { title: 'A bad substring asrevision', link: 'https://example.org/substring', published: 40 },
  ] });
  const feeds = [{ title: 'Example', url: 'https://example.org/feed', description: '', topics: ['sre'], verified: true, saved: true }];
  const articles = await findChatArticles(feeds, ['SRE']);
  expect(articles.map(article => article.url)).toEqual(['https://example.org/sre']);
});

test('accepts articles from a topic-specific feed even when individual titles omit the topic', async () => {
  (fetchFeed as jest.Mock).mockResolvedValue({ title: 'SRE Weekly', items: [
    { title: 'Incident review: connection saturation', link: 'https://example.org/incident', published: 50 },
  ] });
  const feeds = [{ title: 'SRE Weekly', url: 'https://example.org/feed', description: '', topics: ['sre'], verified: true, saved: true }];
  expect(await findChatArticles(feeds, ['SRE'])).toHaveLength(1);
});

test('limits today requests to the user time zone and excludes undated items', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-03T01:00:00Z'));
  (fetchFeed as jest.Mock).mockResolvedValue({ title: 'SRE Weekly', items: [
    { title: 'Today in Japan', link: 'https://example.org/today', published: Date.parse('2026-12-02T16:00:00Z') },
    { title: 'Yesterday in Japan', link: 'https://example.org/yesterday', published: Date.parse('2026-12-02T14:00:00Z') },
    { title: 'Undated', link: 'https://example.org/unknown', published: 0 },
  ] });
  const feeds = [{ title: 'SRE Weekly', url: 'https://example.org/feed', description: '', topics: ['sre'], verified: true, saved: true }];
  const articles = await findChatArticles(feeds, ['SRE'], 10, 'Asia/Tokyo');
  expect(articles.map(article => article.url)).toEqual(['https://example.org/today']);
  jest.useRealTimers();
});

test('matches a single Japanese topic without treating unrelated articles as matches', async () => {
  (fetchFeed as jest.Mock).mockResolvedValue({ title: 'Health news', items: [
    { title: '新しい薬の安全情報', link: 'https://example.org/drug', published: 20 },
    { title: '健康習慣について', link: 'https://example.org/other', published: 30 },
  ] });
  const feeds = [{ title: 'Health news', url: 'https://example.org/feed', description: '', topics: [], verified: true, saved: true }];
  expect((await findChatArticles(feeds, ['薬'])).map(article => article.url)).toEqual(['https://example.org/drug']);
});
