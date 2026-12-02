import { handleGetFeedArticles } from './articles.js';
import { getItem, queryItems } from '../lib/dynamodb.js';
import { ONS_RELEASE_FEED } from '../lib/cache-policy.js';

jest.mock('../lib/dynamodb.js', () => ({ getItem: jest.fn(), queryItems: jest.fn() }));

describe('cached feed articles', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns non-expired titles and links but omits unapproved summaries', async () => {
    (getItem as jest.Mock).mockResolvedValue({ title: 'Example', cacheSummaryAllowed: false });
    (queryItems as jest.Mock).mockResolvedValue([
      { title: 'News', link: 'https://example.com/news', published: 123, summary: 'Restricted' },
      { title: 'Expired', link: 'https://example.com/old', ttl: 1 },
    ]);
    const result = await handleGetFeedArticles('feed', 20);
    expect(result.articles).toEqual([{ title: 'News', link: 'https://example.com/news', published: 123 }]);
  });

  it('returns a summary only when reuse was approved', async () => {
    (getItem as jest.Mock).mockResolvedValue({ title: 'ONS', url: ONS_RELEASE_FEED, cacheSummaryAllowed: true, summaryPolicy: 'ons-ogl-v3' });
    (queryItems as jest.Mock).mockResolvedValue([{ title: 'News', link: 'https://www.ons.gov.uk/example', summary: 'Allowed' }]);
    expect((await handleGetFeedArticles('feed', 1)).articles[0]).toMatchObject({ summary: 'Allowed', rights: { id: 'ons-ogl-v3', license: 'Open Government Licence v3.0' } });
  });

  it('does not expose hidden feeds', async () => {
    (getItem as jest.Mock).mockResolvedValue({ flags: ['reported'] });
    await expect(handleGetFeedArticles('feed', 10)).rejects.toThrow('Feed not found');
    expect(queryItems).not.toHaveBeenCalled();
  });
});
