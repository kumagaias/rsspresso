import { handleGetDigest } from './digest.js';
import { getUserProfile, getUnreadItems, getFeedMetadata, putItem } from '../lib/dynamodb.js';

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
});
