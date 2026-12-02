const send = jest.fn();
jest.mock('@aws-sdk/client-dynamodb', () => ({ DynamoDBClient: jest.fn() }));
jest.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send }) },
  UpdateCommand: class { constructor(public input: unknown) {} },
}));

import { consumeRateLimit, RateLimitStoreUnavailableError } from './rateLimit.js';

describe('request rate limit', () => {
  beforeEach(() => send.mockReset());

  it('uses a conditional atomic increment and reports remaining requests', async () => {
    send.mockResolvedValue({ Attributes: { requestCount: 3 } });
    const result = await consumeRateLimit('chat', '192.0.2.1', 10, 3600000);
    expect(result).toMatchObject({ allowed: true, remaining: 7 });
    expect(send.mock.calls[0][0].input.ConditionExpression).toContain('#count < :limit');
    expect(send.mock.calls[0][0].input.Key.PK).not.toContain('192.0.2.1');
  });

  it('rejects requests at the limit and fails closed on store errors', async () => {
    send.mockRejectedValueOnce(Object.assign(new Error(), { name: 'ConditionalCheckFailedException' }));
    await expect(consumeRateLimit('chat', 'client', 10, 3600000)).resolves.toMatchObject({ allowed: false, remaining: 0 });
    send.mockRejectedValueOnce(new Error('unavailable'));
    await expect(consumeRateLimit('chat', 'client', 10, 3600000)).rejects.toBeInstanceOf(RateLimitStoreUnavailableError);
  });
});
