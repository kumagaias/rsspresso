import { handleChat } from './chat.js';
import { discoverFeeds } from '../lib/feed-discovery.js';
import { createChatPlan } from '../lib/chat-ai.js';

jest.mock('./catalog.js', () => ({ handleSearchCatalog: jest.fn() }));
jest.mock('../lib/feed-discovery.js', () => ({ discoverFeeds: jest.fn() }));
jest.mock('../lib/chat-ai.js', () => ({ createChatPlan: jest.fn() }));

describe('chat discovery', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns only validated feeds for a Japanese URL request', async () => {
    (discoverFeeds as jest.Mock).mockResolvedValue([
      { valid: true, url: 'https://example.com/feed', title: 'News', description: 'Updates' },
      { valid: false, url: 'https://example.com/bad', title: 'Bad' },
    ]);
    const result = await handleChat('https://example.com/ のRSSを探して', 'ja');
    expect(result.response).toContain('確認できた');
    expect(result.feeds).toEqual([{ title: 'News', url: 'https://example.com/feed', description: 'Updates', topics: [], verified: true }]);
    expect(createChatPlan).not.toHaveBeenCalled();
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
});
