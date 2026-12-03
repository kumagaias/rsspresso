import { getItem, putItem } from './dynamodb.js';
import { readChatProgress, saveChatProgress, validProgressId } from './chat-progress.js';

jest.mock('./dynamodb.js', () => ({ getItem: jest.fn(), putItem: jest.fn() }));

test('only accepts random hexadecimal progress identifiers', () => {
  expect(validProgressId('a'.repeat(32))).toBe(true);
  expect(validProgressId('not-a-progress-id')).toBe(false);
});

test('stores only the hashed ID and stage, and does not return expired stages', async () => {
  await saveChatProgress('a'.repeat(32), 'discover');
  const item = (putItem as jest.Mock).mock.calls[0][0];
  expect(item.PK).not.toContain('a'.repeat(32));
  expect(item).toMatchObject({ SK: 'STATE', stage: 'discover' });
  (getItem as jest.Mock).mockResolvedValueOnce({ stage: 'validate', ttl: 1 });
  expect(await readChatProgress('a'.repeat(32))).toBeNull();
});
