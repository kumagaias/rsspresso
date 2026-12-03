import { countCatalog } from './catalog-count.js';
import { docClient } from '../lib/dynamodb.js';

jest.mock('../lib/dynamodb.js', () => ({ docClient: { send: jest.fn() } }));

test('counts unique canonical feeds after applying status and language filters', async () => {
  (docClient.send as jest.Mock)
    .mockResolvedValueOnce({ Items: [{ feedId: 'a' }, { feedId: 'b' }, { feedId: 'a' }] })
    .mockResolvedValueOnce({ Items: [] })
    .mockResolvedValueOnce({ Responses: { 'rsspresso-prd': [
      { feedId: 'a', status: 'healthy', lang: 'ja' },
      { feedId: 'b', status: 'dead', lang: 'ja' },
    ] } });
  expect(await countCatalog(undefined, 'ja', 'active')).toBe(1);
});
