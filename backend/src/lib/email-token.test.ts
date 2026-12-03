import { docClient } from './dynamodb.js';
import { hashApiKey, verifyApiKey } from './auth.js';
import { emailIdentity, emailRateIdentity, InvalidEmailCodeError, normalizeEmail, sendVerificationCode, ses, verifyEmailAndIssue } from './email-token.js';

jest.mock('./dynamodb.js', () => ({ docClient: { send: jest.fn() } }));
jest.mock('./auth.js', () => ({ hashApiKey: jest.fn(), verifyApiKey: jest.fn() }));

const email = 'reader@example.com';
const challenge = { challengeId: 'challenge-1', codeHash: 'hashed-code', epoch: 0, attempts: 1, expiresAt: Date.now() + 60_000 };
const sesSend = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  (ses as unknown as { send: jest.Mock }).send = sesSend;
  (hashApiKey as jest.Mock).mockResolvedValue('hash-only');
  (verifyApiKey as jest.Mock).mockResolvedValue(true);
  sesSend.mockResolvedValue({});
});

test('normalizes valid addresses and rejects header injection or malformed addresses', () => {
  expect(normalizeEmail(' Reader@Example.com ')).toBe('Reader@example.com');
  expect(normalizeEmail('reader@example.com\nBcc:other@example.com')).toBeNull();
  expect(normalizeEmail('reader..name@example.com')).toBeNull();
  expect(emailIdentity('First.Last+news@gmail.com')).toBe(emailIdentity('firstlast@gmail.com'));
  expect(emailRateIdentity('Reader@example.com')).toBe(emailRateIdentity('reader@example.com'));
  expect(emailIdentity('Reader@example.com')).not.toBe(emailIdentity('reader@example.com'));
});

test('stores a hash of the verification code and emails the code', async () => {
  (docClient.send as jest.Mock).mockResolvedValue({});
  const challengeId = await sendVerificationCode(email, 'en');
  const stored = (docClient.send as jest.Mock).mock.calls[1][0].input.Item;
  const mail = sesSend.mock.calls[0][0].input;
  const code = mail.Content.Simple.Body.Text.Data.match(/\b\d{8}\b/)[0];
  expect(stored.codeHash).toBe('hash-only');
  expect(stored.SK).toBe(`CHALLENGE#${challengeId}`);
  expect(JSON.stringify(stored)).not.toContain(code);
  expect(JSON.stringify(stored)).not.toContain(email);
  expect(mail.Destination.ToAddresses).toEqual([email]);
  expect(mail.Content.Simple.Body.Text.Data).toContain('https://rsspresso.kumagaias.com/#setup');
});

test('does not issue a token until the code has been verified', async () => {
  (docClient.send as jest.Mock).mockResolvedValue({ Attributes: challenge });
  (verifyApiKey as jest.Mock).mockResolvedValue(false);
  await expect(verifyEmailAndIssue(email, '12345678', 'challenge-1', false)).rejects.toBeInstanceOf(InvalidEmailCodeError);
  expect(docClient.send).toHaveBeenCalledTimes(1);
  expect(sesSend).not.toHaveBeenCalled();
});

test('requires explicit replacement after a verified existing account', async () => {
  (docClient.send as jest.Mock).mockResolvedValueOnce({ Attributes: challenge }).mockResolvedValueOnce({}).mockResolvedValueOnce({ Item: { apiKeyId: 'old-id' } });
  await expect(verifyEmailAndIssue(email, '12345678', 'challenge-1', false)).resolves.toEqual({ alreadyIssued: true });
  expect(docClient.send).toHaveBeenCalledTimes(3);
  expect(sesSend).not.toHaveBeenCalled();
});

test('replaces the old key atomically and never writes the new token in plaintext', async () => {
  (docClient.send as jest.Mock).mockResolvedValueOnce({ Attributes: challenge }).mockResolvedValueOnce({}).mockResolvedValueOnce({ Item: { apiKeyId: 'old-id' } }).mockResolvedValueOnce({});
  const result = await verifyEmailAndIssue(email, '12345678', 'challenge-1', true);
  expect(result.alreadyIssued).toBe(false);
  if (result.alreadyIssued) throw new Error('expected token');
  const transaction = (docClient.send as jest.Mock).mock.calls[3][0].input.TransactItems;
  expect(transaction).toHaveLength(5);
  expect(transaction[4].Delete.Key.PK).toBe('APIKEY#old-id');
  expect(transaction[1].Update.ExpressionAttributeValues[':next']).toBe(1);
  expect(JSON.stringify(transaction)).not.toContain(result.token);
  expect(sesSend).not.toHaveBeenCalled();
});

test('does not issue a token if a concurrent request already consumed the code', async () => {
  const conflict = new Error('conflict'); conflict.name = 'TransactionCanceledException';
  (docClient.send as jest.Mock).mockResolvedValueOnce({ Attributes: challenge }).mockResolvedValueOnce({}).mockResolvedValueOnce({}).mockRejectedValueOnce(conflict);
  await expect(verifyEmailAndIssue(email, '12345678', 'challenge-1', false)).rejects.toBeInstanceOf(InvalidEmailCodeError);
  expect(sesSend).not.toHaveBeenCalled();
});

test('creates independent challenges for repeated email requests', async () => {
  (docClient.send as jest.Mock).mockResolvedValue({});
  const first = await sendVerificationCode(email, 'en');
  const second = await sendVerificationCode(email, 'en');
  expect(first).not.toEqual(second);
  expect((docClient.send as jest.Mock).mock.calls[1][0].input.Item.SK).not.toEqual((docClient.send as jest.Mock).mock.calls[3][0].input.Item.SK);
});

test('rejects a previously issued code after another session rotates the token', async () => {
  (docClient.send as jest.Mock).mockResolvedValueOnce({ Attributes: challenge }).mockResolvedValueOnce({ Item: { epoch: 1 } });
  await expect(verifyEmailAndIssue(email, '12345678', 'challenge-1', true)).rejects.toBeInstanceOf(InvalidEmailCodeError);
  expect(docClient.send).toHaveBeenCalledTimes(2);
});
