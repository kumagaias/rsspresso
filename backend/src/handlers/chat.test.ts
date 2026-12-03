import { handleChat } from './chat.js';
import { discoverFeeds } from '../lib/feed-discovery.js';
import { createChatPlan } from '../lib/chat-ai.js';
import { handleSearchCatalog } from './catalog.js';
import { handlePublicAddFeed } from './discover.js';
import { consumeRateLimit } from '../lib/rateLimit.js';
import { findChatArticles } from './chat-articles.js';

jest.mock('./catalog.js', () => ({ handleSearchCatalog: jest.fn() }));
jest.mock('../lib/feed-discovery.js', () => ({ discoverFeeds: jest.fn() }));
jest.mock('../lib/chat-ai.js', () => ({ createChatPlan: jest.fn() }));
jest.mock('./discover.js', () => ({ handlePublicAddFeed: jest.fn() }));
jest.mock('../lib/rateLimit.js', () => ({ consumeRateLimit: jest.fn() }));
jest.mock('./chat-articles.js', () => ({ ...jest.requireActual('./chat-articles.js'), findChatArticles: jest.fn() }));

describe('chat discovery', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true });
    (handlePublicAddFeed as jest.Mock).mockResolvedValue({ existing: false });
  });

  it('returns only validated feeds for a Japanese URL request', async () => {
    (discoverFeeds as jest.Mock).mockResolvedValue([
      { valid: true, url: 'https://example.com/feed', title: 'News', description: 'Updates' },
      { valid: false, url: 'https://example.com/bad', title: 'Bad' },
    ]);
    const result = await handleChat('https://example.com/ のRSSを探して', 'ja');
    expect(result.response).toContain('登録を試みました');
    expect(result.feeds).toEqual([{ title: 'News', url: 'https://example.com/feed', description: 'Updates', topics: [], verified: true, saved: true }]);
    expect(handlePublicAddFeed).toHaveBeenCalledWith('https://example.com/feed', []);
    expect(createChatPlan).not.toHaveBeenCalled();
  });

  it('reports an unsaved candidate if revalidation or registration fails', async () => {
    (discoverFeeds as jest.Mock).mockResolvedValue([{ valid: true, url: 'https://example.com/feed', title: 'News' }]);
    (handlePublicAddFeed as jest.Mock).mockRejectedValue(new Error('Invalid feed'));
    const result = await handleChat('https://example.com/', 'en');
    expect(result.feeds[0].saved).toBe(false);
  });

  it('checks suggested publisher sites and reports when none pass', async () => {
    (createChatPlan as jest.Mock).mockResolvedValue({
      intent: 'discover', reply: 'I will look for sources.', topics: ['SRE'], websiteUrls: ['https://example.com/'],
    });
    (discoverFeeds as jest.Mock).mockResolvedValue([{ valid: false, url: 'https://example.com/feed' }]);
    const result = await handleChat('Discover SRE feeds', 'en');
    expect(result.feeds).toEqual([]);
    expect(result.response).toContain('could not verify');
    expect(discoverFeeds).toHaveBeenCalledWith('https://example.com/');
  });

  it('returns articles instead of feed cards when the user asks for articles', async () => {
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [{ url: 'https://example.com/feed', title: 'SRE', topics: ['SRE'] }] });
    (findChatArticles as jest.Mock).mockResolvedValue([{ title: 'Incident review', url: 'https://example.com/post', source: 'SRE', published: 1 }]);
    const result = await handleChat('SRE の記事を10件', 'ja');
    expect(result.action).toBe('articles');
    expect(result.articles).toHaveLength(1);
    expect(result.feeds).toEqual([]);
    expect(createChatPlan).not.toHaveBeenCalled();
    expect(handleSearchCatalog).toHaveBeenCalledWith('SRE', undefined, 12);
  });

  it('uses the model to reinterpret an unsuccessful article query', async () => {
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [{ url: 'https://example.com/feed', title: 'SRE', topics: ['SRE'] }] });
    (findChatArticles as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([{ title: 'Incident review', url: 'https://example.com/post', source: 'SRE', published: 1 }]);
    (createChatPlan as jest.Mock).mockResolvedValue({ intent: 'articles', topics: ['SRE'], websiteUrls: [], reply: '' });
    const result = await handleChat('SRE エンジニアが読む記事', 'ja');
    expect(result.articles).toHaveLength(1);
    expect(handleSearchCatalog).toHaveBeenLastCalledWith('SRE', undefined, 100);
  });

  it('discovers, validates and saves suggested sources when article search is empty', async () => {
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [] });
    (findChatArticles as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ title: 'Design', url: 'https://example.com/post', source: 'Design', published: 1 }]);
    (createChatPlan as jest.Mock).mockResolvedValue({ intent: 'articles', topics: ['design'], websiteUrls: ['https://example.com/'], reply: '' });
    (discoverFeeds as jest.Mock).mockResolvedValue([{ valid: true, url: 'https://example.com/feed', title: 'Design' }, { valid: false, url: 'https://example.com/bad' }]);
    const result = await handleChat('デザイナー向け記事を', 'ja');
    expect(handlePublicAddFeed).toHaveBeenCalledWith('https://example.com/feed', ['design']);
    expect(handlePublicAddFeed).toHaveBeenCalledTimes(1);
    expect(result.articles).toHaveLength(1);
  });

  it('asks for sources again when the first article plan has no sites', async () => {
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [] });
    (findChatArticles as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ title: 'Travel', url: 'https://example.com/post', source: 'Travel', published: 1 }]);
    (createChatPlan as jest.Mock)
      .mockResolvedValueOnce({ intent: 'articles', topics: ['travel'], websiteUrls: [], reply: '' })
      .mockResolvedValueOnce({ intent: 'discover', topics: ['travel'], websiteUrls: ['https://example.com/'], reply: '' });
    (discoverFeeds as jest.Mock).mockResolvedValue([{ valid: true, url: 'https://example.com/feed', title: 'Travel' }]);
    const result = await handleChat('旅行の記事を', 'ja');
    expect(createChatPlan).toHaveBeenCalledTimes(2);
    expect(handlePublicAddFeed).toHaveBeenCalledWith('https://example.com/feed', ['travel']);
    expect(result.articles).toHaveLength(1);
  });

  it('reports actual stages during an article search and discovery', async () => {
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [] });
    (findChatArticles as jest.Mock).mockResolvedValue([]);
    (createChatPlan as jest.Mock).mockResolvedValue({ intent: 'articles', topics: ['travel'], websiteUrls: ['https://example.com/'], reply: '' });
    (discoverFeeds as jest.Mock).mockResolvedValue([{ valid: true, url: 'https://example.com/feed', title: 'Travel' }]);
    const progress = jest.fn().mockResolvedValue(undefined);
    await handleChat('旅行の記事を', 'ja', 'UTC', progress);
    expect(progress.mock.calls.map(call => call[0])).toEqual(['catalog', 'articles', 'interpret', 'discover', 'validate', 'articles']);
  });

  it('looks for verified sources when a topic is absent from the catalog', async () => {
    (createChatPlan as jest.Mock)
      .mockResolvedValueOnce({ intent: 'search', reply: 'Searching.', topics: ['SRE'], websiteUrls: [] })
      .mockResolvedValueOnce({ intent: 'discover', reply: '', topics: ['SRE'], websiteUrls: ['https://example.com/'] });
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [] });
    (discoverFeeds as jest.Mock).mockResolvedValue([
      { valid: true, url: 'https://example.com/feed', title: 'SRE' },
      { valid: false, url: 'https://example.com/broken' },
    ]);
    const result = await handleChat('Find SRE feeds', 'en');
    expect(result.feeds.map(feed => feed.url)).toEqual(['https://example.com/feed']);
    expect(result.response).toContain('newly discovered');
  });

  it('treats an RSS request as a feed search even if the model selects articles', async () => {
    (createChatPlan as jest.Mock).mockResolvedValue({ intent: 'articles', reply: 'Searching.', topics: ['SRE'], websiteUrls: [] });
    (handleSearchCatalog as jest.Mock).mockResolvedValue({ feeds: [{ title: 'SRE Weekly', url: 'https://example.com/feed', topics: ['SRE'] }] });
    const result = await handleChat('sre rss', 'en');
    expect(result.action).toBe('search');
    expect(result.feeds).toHaveLength(1);
  });
});
