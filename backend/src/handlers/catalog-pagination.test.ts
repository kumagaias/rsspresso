import { getCatalogPage } from './catalog-pagination.js';
import { docClient, getItem } from '../lib/dynamodb.js';

jest.mock('../lib/dynamodb.js', () => ({ docClient: { send: jest.fn() }, getItem: jest.fn() }));

beforeEach(() => jest.resetAllMocks());

test('continues after the previous page without repeating its feed', async () => {
  (docClient.send as jest.Mock)
    .mockResolvedValueOnce({ Items: [{ PK: 'FEED#one', feedId: 'one' }], LastEvaluatedKey: { PK: 'FEED#one', SK: 'META', StatusPK: 'STATUS#healthy', TimeSK: 'TIME#1' } })
    .mockResolvedValueOnce({ Items: [{ PK: 'FEED#two', feedId: 'two' }], LastEvaluatedKey: { PK: 'FEED#two', SK: 'META', StatusPK: 'STATUS#healthy', TimeSK: 'TIME#2' } });
  (getItem as jest.Mock).mockImplementation(async (pk: string) => ({ feedId: pk.slice(5), title: 'Feed', url: 'https://example.com/feed', status: 'healthy' }));
  const first = await getCatalogPage(undefined, undefined, 1);
  const second = await getCatalogPage(undefined, undefined, 1, first.nextOffset);
  expect(first.items.map(item => item.id)).toEqual(['one']);
  expect(second.items.map(item => item.id)).toEqual(['two']);
  expect((docClient.send as jest.Mock).mock.calls[1][0].input.ExclusiveStartKey.PK).toBe('FEED#one');
});

test('rejects a cursor used with different filters', async () => {
  const cursor = Buffer.from(JSON.stringify({ partition: 0, topic: 'sre', lang: 'en', status: 'active' })).toString('base64url');
  await expect(getCatalogPage('rust', 'en', 10, cursor)).rejects.toThrow('Invalid catalog cursor');
});

test('shows inactive feeds with the inactive filter', async () => {
  (docClient.send as jest.Mock)
    .mockResolvedValueOnce({ Items: [] })
    .mockResolvedValueOnce({ Items: [] })
    .mockResolvedValueOnce({ Items: [{ PK: 'FEED#old', feedId: 'old' }] });
  (getItem as jest.Mock).mockResolvedValue({ feedId: 'old', title: 'Old feed', url: 'https://example.com/', status: 'dead' });
  const page = await getCatalogPage(undefined, undefined, 10, undefined, 'inactive');
  expect(page.items).toEqual([expect.objectContaining({ id: 'old', status: 'inactive' })]);
});
