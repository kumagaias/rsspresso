import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from './index.js';
import { requireCognitoUser } from './lib/cognito.js';
import { consumeRateLimit } from './lib/rateLimit.js';
import { issueApiKeyForUser } from './lib/auth.js';
import { HttpError } from './lib/http.js';
import { handleChat } from './handlers/chat.js';

jest.mock('./lib/cognito.js', () => ({ requireCognitoUser: jest.fn(), publicCognitoConfig: jest.fn() }));
jest.mock('./lib/rateLimit.js', () => ({ consumeRateLimit: jest.fn(), RateLimitStoreUnavailableError: class extends Error {} }));
jest.mock('./lib/auth.js', () => ({ issueApiKeyForUser: jest.fn() }));
jest.mock('./lib/dynamodb.js', () => ({ getUserProfile: jest.fn(), ApiKeyRotationConflictError: class extends Error {} }));
jest.mock('./handlers/chat.js', () => ({ handleChat: jest.fn() }));
jest.mock('./handlers/mcp.js', () => ({}));
jest.mock('./handlers/discover.js', () => ({ FeedInputError: class extends Error {} }));
jest.mock('./handlers/catalog.js', () => ({}));
jest.mock('./lib/chat-ai.js', () => ({ ChatAiUnavailableError: class extends Error {} }));

const request = {
  rawPath: '/v1/keys', headers: {},
  requestContext: { requestId: 'test', http: { method: 'POST', sourceIp: '192.0.2.1' } },
} as APIGatewayProxyEventV2;

describe('token issuance endpoint', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects unauthenticated requests before issuing a key', async () => {
    (requireCognitoUser as jest.Mock).mockRejectedValue(new HttpError('Sign-in required', 401));
    const response = await handler(request) as { statusCode: number };
    expect(response.statusCode).toBe(401);
    expect(issueApiKeyForUser).not.toHaveBeenCalled();
  });

  it('blocks issuance when the account reaches its limit', async () => {
    (requireCognitoUser as jest.Mock).mockResolvedValue('user');
    (consumeRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: false, resetAt: Date.now() + 60000 });
    const response = await handler(request) as { statusCode: number };
    expect(response.statusCode).toBe(429);
    expect(issueApiKeyForUser).not.toHaveBeenCalled();
  });
});

describe('aggregate protection', () => {
  it('blocks chat before invoking AI when the shared limit is reached', async () => {
    (consumeRateLimit as jest.Mock).mockReset().mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: false, resetAt: Date.now() + 60000 });
    const chatRequest = {
      ...request, rawPath: '/v1/chat', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Find feeds' }),
    } as APIGatewayProxyEventV2;
    const response = await handler(chatRequest) as { statusCode: number };
    expect(response.statusCode).toBe(429);
    expect(consumeRateLimit).toHaveBeenLastCalledWith('chat_total', 'all', 1000, 3600000);
    expect(handleChat).not.toHaveBeenCalled();
  });
});
