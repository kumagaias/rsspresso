import { handleGetDigest } from './digest.js';
import { getUserProfile, getUnreadItems, getFeedMetadata, putItem } from '../lib/dynamodb.js';
import { ONS_RELEASE_FEED } from '../lib/cache-policy.js';

jest.mock('../lib/dynamodb.js', () => ({
  getUserProfile: jest.fn(), getUnreadItems: jest.fn(), getFeedMetadata: jest.fn(), putItem: jest.fn(), updateItem: jest.fn(),
}));

describe('digest read tracking', () => {
  beforeEach(() => jest.resetAllMocks());
  it('marks only the returned article as read when the limit is one', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue({ interests: ['rss'] });
    (getFeedMetadata as jest.Mock).mockResolvedValue({ title: 'Feed', topics: [] });
    (getUnreadItems as jest.Mock).mockResolvedValue([
      { PK: 'FEED#f', SK: 'ITEM#1#a', title: 'rss older', summary: '', link: 'https://example.com/a', published: 1 },
      { PK: 'FEED#f', SK: 'ITEM#2#b', title: 'rss newer', summary: '', link: 'https://example.com/b', published: 2 },
    ]);
    const result = await handleGetDigest('user', { limit: 1 });
    expect(result.articles).toHaveLength(1);
    expect(putItem).toHaveBeenCalledTimes(1);
    expect(putItem).toHaveBeenCalledWith(expect.objectContaining({ PK: 'USER#user', SK: 'READ#f#ITEM#1#a' }));
  });

  it('includes subscribed articles when no interests are configured', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue({ interests: [] });
    (getFeedMetadata as jest.Mock).mockResolvedValue({ title: 'Feed', topics: [] });
    (getUnreadItems as jest.Mock).mockResolvedValue([
      { PK: 'FEED#f', SK: 'ITEM#1#a', title: 'News', summary: '', link: 'https://example.com/a', published: 1 },
    ]);
    const result = await handleGetDigest('user');
    expect(result.articles).toHaveLength(1);
  });

  it('suppresses legacy summaries without a reviewed policy and attributes approved summaries', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue({ interests: [] });
    (getUnreadItems as jest.Mock).mockResolvedValue([
      { PK: 'FEED#other', SK: 'ITEM#1#a', title: 'Other', summary: 'Unreviewed', link: 'https://example.com/a', published: 1 },
      { PK: 'FEED#ons', SK: 'ITEM#2#b', title: 'ONS', summary: 'Licensed summary', link: 'https://www.ons.gov.uk/a', published: 2 },
    ]);
    (getFeedMetadata as jest.Mock).mockImplementation(async id => id === 'ons'
      ? { title: 'ONS', url: ONS_RELEASE_FEED, cacheSummaryAllowed: true, summaryPolicy: 'ons-ogl-v3' }
      : { title: 'Other', url: 'https://example.com/feed' });
    const result = await handleGetDigest('user');
    expect(result.articles[0].summary).toBe('');
    expect(result.articles[1]).toMatchObject({ summary: 'Licensed summary', rights: { id: 'ons-ogl-v3' } });
  });
});
