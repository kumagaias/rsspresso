import { handleSearchCatalog } from './catalog.js';
import { getItem, queryItems } from '../lib/dynamodb.js';

jest.mock('../lib/dynamodb.js', () => ({ queryItems: jest.fn(), getItem: jest.fn(), putItem: jest.fn() }));

describe('catalog topic lookup', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (getItem as jest.Mock).mockResolvedValue({ feedId: 'f', title: 'Feed', url: 'https://example.com/feed', lang: 'en', topics: ['SRE'], status: 'healthy' });
  });
  it('searches normalized and legacy topic keys without duplicate feeds', async () => {
    (queryItems as jest.Mock).mockResolvedValue([{ feedId: 'f', title: 'Feed', url: 'https://example.com/feed', lang: 'en' }]);
    const result = await handleSearchCatalog('SRE', 'en', 10);
    expect(result.feeds).toHaveLength(1);
    expect(queryItems).toHaveBeenCalledWith('TopicPK = :topic', { ':topic': 'TOPIC#sre' }, 10, true, 'GSI2-TopicIndex');
    expect(queryItems).toHaveBeenCalledWith('TopicPK = :topic', { ':topic': 'TOPIC#SRE' }, 10, true, 'GSI2-TopicIndex');
  });

  it('lists feeds without requiring a topic', async () => {
    (queryItems as jest.Mock).mockImplementation(async (_condition, values) =>
      values[':status'] === 'STATUS#healthy'
        ? [{ feedId: 'f', title: 'Feed', url: 'https://example.com/feed', lang: 'en', topics: ['SRE'] }]
        : []);
    const result = await handleSearchCatalog(undefined, undefined, 10);
    expect(result.feeds).toEqual([expect.objectContaining({ id: 'f', title: 'Feed', topics: ['SRE'] })]);
  });

  it('omits feeds whose canonical record is dead or reported', async () => {
    (queryItems as jest.Mock).mockResolvedValue([{ feedId: 'f' }]);
    (getItem as jest.Mock).mockResolvedValue({ feedId: 'f', status: 'dead' });
    expect((await handleSearchCatalog('SRE')).feeds).toEqual([]);
    (getItem as jest.Mock).mockResolvedValue({ feedId: 'f', status: 'healthy', flags: ['reported'] });
    expect((await handleSearchCatalog('SRE')).feeds).toEqual([]);
  });
});
