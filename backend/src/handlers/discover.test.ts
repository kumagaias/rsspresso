import { FeedInputError, handleDiscoverFeeds, handlePublicAddFeed, handleSubmitFeed } from './discover.js';
import { fetchFeed } from '../lib/feed-discovery.js';
import { saveFeedToCatalog } from '../lib/feed-catalog.js';
import { consumeRateLimit } from '../lib/rateLimit.js';

jest.mock('../lib/feed-discovery.js', () => ({ fetchFeed: jest.fn(), discoverFeeds: jest.fn() }));
jest.mock('../lib/feed-catalog.js', () => ({ saveFeedToCatalog: jest.fn() }));
jest.mock('../lib/ssrf.js', () => ({ normalizeURL: (url: string) => url }));
jest.mock('../lib/dynamodb.js', () => ({}));
jest.mock('../lib/rateLimit.js', () => ({ consumeRateLimit: jest.fn() }));

describe('public feed submission', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects invalid feeds without saving them', async () => {
    (fetchFeed as jest.Mock).mockRejectedValue(new Error('Invalid feed'));
    await expect(handlePublicAddFeed('https://example.com/feed', ['SRE'])).rejects.toBeInstanceOf(FeedInputError);
    expect(saveFeedToCatalog).not.toHaveBeenCalled();
  });

  it('saves a newly validated feed with the supplied topics', async () => {
    const feed = { title: 'Example', description: 'News', items: [] };
    (fetchFeed as jest.Mock).mockResolvedValue(feed);
    (saveFeedToCatalog as jest.Mock).mockResolvedValue({ feedId: 'id', existing: false });
    await expect(handlePublicAddFeed('https://example.com/feed', ['SRE'])).resolves.toMatchObject({ feedId: 'id' });
    expect(saveFeedToCatalog).toHaveBeenCalledWith('https://example.com/feed', feed, ['SRE']);
  });
});

describe('MCP daily quotas', () => {
  it('rejects discovery and submission before fetching once the account limit is reached', async () => {
    (consumeRateLimit as jest.Mock).mockReset().mockResolvedValue({ allowed: false });
    (fetchFeed as jest.Mock).mockClear();
    await expect(handleDiscoverFeeds('https://example.com/', 'user')).rejects.toThrow('quota exceeded');
    await expect(handleSubmitFeed('https://example.com/feed', [], 'user')).rejects.toThrow('quota exceeded');
    expect(consumeRateLimit).toHaveBeenNthCalledWith(1, 'discover_daily', 'user', 50, 86400000);
    expect(consumeRateLimit).toHaveBeenNthCalledWith(2, 'submit_daily', 'user', 10, 86400000);
    expect(fetchFeed).not.toHaveBeenCalled();
  });
});
