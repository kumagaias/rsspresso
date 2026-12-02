import { createHash } from 'node:crypto';
import { handleCheckFeedHealth } from './health.js';
import { getItem, putItem, updateItem } from '../lib/dynamodb.js';
import { fetchFeed } from '../lib/feed-parser.js';

jest.mock('../lib/dynamodb.js', () => ({ getItem: jest.fn(), putItem: jest.fn(), updateItem: jest.fn() }));
jest.mock('../lib/feed-parser.js', () => ({ fetchFeed: jest.fn() }));
jest.mock('../lib/feed-discovery.js', () => ({ discoverFeeds: jest.fn() }));
jest.mock('../lib/feed-catalog.js', () => ({ saveRecoveredFeedUrl: jest.fn() }));
jest.mock('../lib/ssrf.js', () => ({ normalizeURL: (url: string) => url }));

it('resolves a registered URL and indexes its recovered health on canonical metadata', async () => {
  const url = 'https://example.com/feed';
  (getItem as jest.Mock).mockReset().mockResolvedValueOnce({ feedId: 'id' })
    .mockResolvedValueOnce({ url, title: 'Example', consecutiveFailures: 2 });
  (fetchFeed as jest.Mock).mockResolvedValue({ items: [] });
  (putItem as jest.Mock).mockReset();
  (updateItem as jest.Mock).mockReset();
  const result = await handleCheckFeedHealth(url, 'user');
  const hash = createHash('sha256').update(url).digest('hex');
  expect(getItem).toHaveBeenNthCalledWith(1, `URL#${hash}`, 'FEED');
  expect(result.status).toBe('revived');
  expect(updateItem).toHaveBeenCalledWith('FEED#id', 'META', expect.objectContaining({ StatusPK: 'STATUS#revived' }));
  expect(putItem).toHaveBeenCalledWith(expect.not.objectContaining({ StatusPK: expect.anything() }));
});
