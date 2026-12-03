import { docClient, getUnreadItems, getUserSubscriptions, replaceUserApiKey } from './dynamodb.js';

describe('API key rotation transaction', () => {
  afterEach(() => jest.restoreAllMocks());

  it('conditions replacement on the previously observed key', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({ Item: { apiKeyId: 'old', createdAt: 1, interests: ['rss'], dailyQuota: { discover: 2, submit: 1, lastReset: 1 } } });
    send.mockResolvedValueOnce({});
    await replaceUserApiKey('user', 'hash', 'new', 123, 'ciphertext');
    const transaction = send.mock.calls[1][0].input.TransactItems;
    expect(transaction[0].Delete.Key.PK).toBe('APIKEY#old');
    expect(transaction[1].Update.ConditionExpression).toBe('#id = :previousId');
    expect(transaction[1].Update.ExpressionAttributeValues[':previousId']).toBe('old');
    expect(transaction[2].Put.Item.PK).toBe('APIKEY#new');
  });

  it('requires no existing key for first issuance', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({}).mockResolvedValueOnce({});
    await replaceUserApiKey('user', 'hash', 'new', 123, 'ciphertext');
    expect(send.mock.calls[1][0].input.TransactItems[0].Update.ConditionExpression).toBe('attribute_not_exists(#id)');
  });
});

describe('unread article pagination', () => {
  afterEach(() => jest.restoreAllMocks());

  it('continues past a page of already-read items', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({ Items: [{ SK: 'SUB#feed' }] });
    send.mockResolvedValueOnce({ Items: [{ SK: 'READ#feed#ITEM#2#a' }] });
    send.mockResolvedValueOnce({ Items: [{ PK: 'FEED#feed', SK: 'ITEM#2#a', published: 2 }], LastEvaluatedKey: { PK: 'FEED#feed', SK: 'ITEM#2#a' } });
    send.mockResolvedValueOnce({ Items: [{ PK: 'FEED#feed', SK: 'ITEM#1#b', published: 1 }] });
    const unread = await getUnreadItems('u');
    expect(unread.map(item => item.SK)).toEqual(['ITEM#1#b']);
    expect(send.mock.calls[3][0].input.ExclusiveStartKey).toEqual({ PK: 'FEED#feed', SK: 'ITEM#2#a' });
  });

  it('ignores an expired article even before DynamoDB TTL deletion', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({ Items: [{ SK: 'SUB#feed' }] });
    send.mockResolvedValueOnce({ Items: [] });
    send.mockResolvedValueOnce({ Items: [{ PK: 'FEED#feed', SK: 'ITEM#1#a', published: 1, ttl: 1 }] });
    await expect(getUnreadItems('u')).resolves.toEqual([]);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('reads all pages of read markers', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({ Items: [{ SK: 'SUB#feed' }] });
    send.mockResolvedValueOnce({ Items: [], LastEvaluatedKey: { PK: 'USER#u', SK: 'READ#feed#first' } });
    send.mockResolvedValueOnce({ Items: [{ SK: 'READ#feed#ITEM#2#a' }] });
    send.mockResolvedValueOnce({ Items: [{ PK: 'FEED#feed', SK: 'ITEM#2#a', published: 2 }] });
    await expect(getUnreadItems('u')).resolves.toEqual([]);
    expect(send.mock.calls[2][0].input.ExclusiveStartKey).toEqual({ PK: 'USER#u', SK: 'READ#feed#first' });
  });
});

describe('subscription pagination', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns subscriptions from every page', async () => {
    const send = jest.spyOn(docClient, 'send') as jest.Mock;
    send.mockResolvedValueOnce({ Items: [{ SK: 'SUB#a' }], LastEvaluatedKey: { PK: 'USER#u', SK: 'SUB#a' } });
    send.mockResolvedValueOnce({ Items: [{ SK: 'SUB#b' }] });
    const subscriptions = await getUserSubscriptions('u');
    expect(subscriptions.map(item => item.SK)).toEqual(['SUB#a', 'SUB#b']);
    expect(send.mock.calls[1][0].input.ExclusiveStartKey).toEqual({ PK: 'USER#u', SK: 'SUB#a' });
  });
});
