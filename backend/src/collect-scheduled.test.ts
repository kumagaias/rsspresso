import type { Context } from 'aws-lambda';
import { readFile } from 'node:fs/promises';
import { collectScheduled } from './collect-scheduled.js';
import { docClient, getItem } from './lib/dynamodb.js';
import { fetchFeed } from './lib/feed-discovery.js';
import { saveFeedToCatalog } from './lib/feed-catalog.js';

jest.mock('node:fs/promises', () => ({ readFile: jest.fn() }));
jest.mock('./lib/dynamodb.js', () => ({ docClient: { send: jest.fn() }, getItem: jest.fn() }));
jest.mock('./lib/feed-discovery.js', () => ({ fetchFeed: jest.fn() }));
jest.mock('./lib/feed-catalog.js', () => ({ saveFeedToCatalog: jest.fn() }));
jest.mock('./lib/ssrf.js', () => ({ normalizeURL: (url: string) => url }));

beforeEach(() => jest.resetAllMocks());

test('collects a recent feed and advances its durable cursor', async () => {
  (readFile as jest.Mock).mockResolvedValue('https://example.com/feed\nhttps://other.example/feed\n');
  (docClient.send as jest.Mock).mockResolvedValueOnce({ Attributes: { offset: 0 } }).mockResolvedValue({});
  (getItem as jest.Mock).mockResolvedValue(null);
  (fetchFeed as jest.Mock).mockResolvedValue({ title: 'News', link: 'https://example.com/', type: 'rss2', items: [
    { title: 'Article', link: 'https://example.com/a', summary: '', published: Date.now() },
  ] });
  (saveFeedToCatalog as jest.Mock).mockResolvedValue({ existing: false });
  const remaining = jest.fn().mockReturnValueOnce(60000).mockReturnValue(0);
  const result = await collectScheduled({ getRemainingTimeInMillis: remaining } as unknown as Context);
  expect(result).toEqual({ checked: 1, added: 1, nextOffset: 1 });
  expect(saveFeedToCatalog).toHaveBeenCalledTimes(1);
  expect((docClient.send as jest.Mock).mock.calls[1][0].input.ExpressionAttributeValues[':offset']).toBe(1);
});

test('skips an overlapping run when another collector owns the lease', async () => {
  const error = new Error('locked');
  error.name = 'ConditionalCheckFailedException';
  (docClient.send as jest.Mock).mockRejectedValue(error);
  await expect(collectScheduled({} as Context)).resolves.toEqual({ skipped: 'already running' });
  expect(readFile).not.toHaveBeenCalled();
});
