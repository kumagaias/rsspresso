import { saveFeedToCatalog, saveRecoveredFeedUrl } from './feed-catalog.js';
import { docClient, getItem } from './dynamodb.js';

jest.mock('./dynamodb.js', () => ({
  docClient: { send: jest.fn() },
  getItem: jest.fn(),
}));
jest.mock('./ssrf.js', () => ({ normalizeURL: (url: string) => url }));

const feed = {
  title: 'Example', link: 'https://example.com/', description: 'Updates',
  items: [], type: 'rss2' as const,
};

describe('catalog registration', () => {
  beforeEach(() => jest.resetAllMocks());

  it('writes the URL mapping, feed metadata and free-form topics atomically', async () => {
    (getItem as jest.Mock).mockResolvedValue(null);
    (docClient.send as jest.Mock).mockResolvedValue({});
    const result = await saveFeedToCatalog('https://example.com/feed', feed, ['SRE', 'independent']);
    const command = (docClient.send as jest.Mock).mock.calls[0][0];
    expect(command.input.TransactItems).toHaveLength(4);
    expect(command.input.TransactItems[0].Put.ConditionExpression).toBe('attribute_not_exists(PK)');
    expect(command.input.TransactItems[1].Put.Item.description).toBe('Updates');
    expect(command.input.TransactItems[1].Put.Item.cacheSummaryAllowed).toBe(false);
    expect(command.input.TransactItems[2].Put.Item.TopicPK).toBe('TOPIC#sre');
    expect(command.input.TransactItems[2].Put.Item.topics).toEqual(['SRE', 'independent']);
    expect(result).toMatchObject({ title: 'Example', topics: ['SRE', 'independent'], existing: false });
  });

  it('returns existing metadata without creating a second feed', async () => {
    (getItem as jest.Mock).mockResolvedValueOnce({ feedId: 'existing' })
      .mockResolvedValueOnce({ title: 'Saved', description: 'Stored', topics: ['SRE'] });
    const result = await saveFeedToCatalog('https://example.com/feed', feed, []);
    expect(result).toMatchObject({ feedId: 'existing', title: 'Saved', existing: true });
    expect(docClient.send).not.toHaveBeenCalled();
  });

  it('propagates transaction failures when no concurrent registration exists', async () => {
    (getItem as jest.Mock).mockResolvedValue(null);
    (docClient.send as jest.Mock).mockRejectedValue(new Error('DynamoDB unavailable'));
    await expect(saveFeedToCatalog('https://example.com/feed', feed, [])).rejects.toThrow('DynamoDB unavailable');
  });

  it('registers a recovered URL and changes the canonical feed atomically', async () => {
    (docClient.send as jest.Mock).mockResolvedValue({});
    await saveRecoveredFeedUrl('id', 'https://old.example/feed', 'https://new.example/feed', 'discovery');
    const writes = (docClient.send as jest.Mock).mock.calls[0][0].input.TransactItems;
    expect(writes).toHaveLength(2);
    expect(writes[0].Put.ConditionExpression).toContain('feedId = :feedId');
    expect(writes[0].Put.Item).toMatchObject({ feedId: 'id', url: 'https://new.example/feed' });
    expect(writes[1].Update.ExpressionAttributeValues).toMatchObject({ ':status': 'revived', ':statusPK': 'STATUS#revived' });
  });
});
