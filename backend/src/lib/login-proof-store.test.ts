import { docClient } from './dynamodb.js';
import { digestLoginProof } from './login-proof.js';
import { checkLoginProof, consumeLoginProof } from './login-proof-store.js';

jest.mock('./dynamodb.js', () => ({ docClient: { send: jest.fn() } }));
const send = docClient.send as jest.Mock;
const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
beforeEach(() => send.mockReset());

test('limits attempts and atomically consumes the shared challenge', async () => {
  send.mockResolvedValueOnce({ Attributes: { codeHash: digestLoginProof('key', id, 'code', '12345678') } });
  expect(await checkLoginProof(id, '12345678', 'code', 'key')).toBe(true);
  send.mockResolvedValueOnce({ Item: { codeHash: digestLoginProof('key', id, 'code', '12345678'), attempts: 1, expiresAt: Date.now() + 5000 } }).mockResolvedValueOnce({});
  expect(await consumeLoginProof(id, '12345678', 'code', 'key')).toBe(true);
  expect(send.mock.calls[0][0].input.ConditionExpression).toContain('attempts < :max');
  expect(send.mock.calls[2][0].input.ConditionExpression).toContain('attribute_not_exists(consumedAt)');
  expect(send.mock.calls[2][0].input.UpdateExpression).toContain('REMOVE encryptedSession, codeHash, linkHash');
});

test('rejects incorrect and already consumed proofs without accepting a replay', async () => {
  send.mockResolvedValueOnce({ Attributes: { codeHash: digestLoginProof('key', id, 'code', '12345678') } });
  expect(await checkLoginProof(id, '00000000', 'code', 'key')).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  send.mockRejectedValueOnce(Object.assign(new Error('used'), { name: 'ConditionalCheckFailedException' }));
  expect(await checkLoginProof(id, '12345678', 'code', 'key')).toBe(false);
});

test('concurrent code and link redemption cannot both consume the same challenge', async () => {
  const record = {
    codeHash: digestLoginProof('key', id, 'code', '12345678'),
    linkHash: digestLoginProof('key', id, 'link', 'a'.repeat(43)),
    attempts: 2,
    expiresAt: Date.now() + 5000,
  };
  let consumed = false;
  send.mockImplementation(async command => {
    if (command.constructor.name === 'GetCommand') return { Item: { ...record } };
    if (command.constructor.name === 'UpdateCommand') {
      if (consumed) throw Object.assign(new Error('already consumed'), { name: 'ConditionalCheckFailedException' });
      consumed = true;
      return {};
    }
    throw new Error('Unexpected command');
  });
  const results = await Promise.all([
    consumeLoginProof(id, '12345678', 'code', 'key'),
    consumeLoginProof(id, 'a'.repeat(43), 'link', 'key'),
  ]);
  expect(results.filter(Boolean)).toHaveLength(1);
});

test('never consumes a challenge after its expiry', async () => {
  send.mockResolvedValueOnce({ Item: { codeHash: digestLoginProof('key', id, 'code', '12345678'), attempts: 1, expiresAt: Date.now() - 1 } });
  expect(await consumeLoginProof(id, '12345678', 'code', 'key')).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
});
