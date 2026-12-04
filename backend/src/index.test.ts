import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from './index.js';
import { requireCognitoUser } from './lib/cognito.js';
import { consumeRateLimit } from './lib/rateLimit.js';
import { issueApiKeyForUser } from './lib/auth.js';
import { HttpError } from './lib/http.js';
import { handleChat } from './handlers/chat.js';
import { emailRateIdentity, normalizeEmail, sendVerificationCode, verifyEmailAndIssue } from './lib/email-token.js';
import { encryptUserToken } from './lib/token-vault.js';
import { getUserProfile } from './lib/dynamodb.js';
import { createHash, randomBytes } from 'node:crypto';
import { startEmailSignIn, tokenEncryptionKey, verifyEmailSignIn, startCustomEmailSignIn, completeCustomEmailSignIn, InvalidLoginProofError } from './lib/cognito-broker.js';

jest.mock('./lib/cognito.js', () => ({ requireCognitoUser: jest.fn(), publicCognitoConfig: jest.fn() }));
jest.mock('./lib/rateLimit.js', () => ({ consumeRateLimit: jest.fn(), RateLimitStoreUnavailableError: class extends Error {} }));
jest.mock('./lib/auth.js', () => ({ issueApiKeyForUser: jest.fn() }));
jest.mock('./lib/cognito-broker.js', () => ({ tokenEncryptionKey: jest.fn(async () => process.env.TOKEN_ENCRYPTION_KEY), canonicalCognitoEmail: (value: string) => value, signUpWithEmail: jest.fn(), confirmEmailSignUp: jest.fn(), startEmailSignIn: jest.fn(), verifyEmailSignIn: jest.fn(), startCustomEmailSignIn: jest.fn(), completeCustomEmailSignIn: jest.fn(), InvalidLoginProofError: class extends Error {}, LoginChallengePendingError: class extends Error {} }));
jest.mock('./lib/dynamodb.js', () => ({ getUserProfile: jest.fn(), ApiKeyRotationConflictError: class extends Error {} }));
jest.mock('./handlers/chat.js', () => ({ handleChat: jest.fn() }));
jest.mock('./handlers/mcp.js', () => ({}));
jest.mock('./handlers/discover.js', () => ({ FeedInputError: class extends Error {} }));
jest.mock('./handlers/catalog.js', () => ({}));
jest.mock('./handlers/catalog-count.js', () => ({}));
jest.mock('./lib/chat-ai.js', () => ({ ChatAiUnavailableError: class extends Error {} }));
jest.mock('./lib/email-token.js', () => ({
  emailRateIdentity: jest.fn(() => 'email-hash'), normalizeEmail: jest.fn((value: unknown) => value),
  sendVerificationCode: jest.fn(), verifyEmailAndIssue: jest.fn(), InvalidEmailCodeError: class extends Error {},
}));

const request = {
  rawPath: '/v1/keys', headers: {},
  requestContext: { requestId: 'test', http: { method: 'POST', sourceIp: '192.0.2.1' } },
} as APIGatewayProxyEventV2;

describe('magic login endpoint', () => {
  const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  const event = (body: object) => ({ ...request, rawPath: '/v1/auth/magic', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as APIGatewayProxyEventV2;
  beforeEach(() => { jest.resetAllMocks(); process.env.COGNITO_BROKER_ENABLED = 'true'; process.env.MAGIC_LOGIN_ENABLED = 'true'; (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true }); (normalizeEmail as jest.Mock).mockImplementation((value: unknown) => value); (emailRateIdentity as jest.Mock).mockReturnValue('email-hash'); });
  afterEach(() => { delete process.env.MAGIC_LOGIN_ENABLED; delete process.env.COGNITO_BROKER_ENABLED; });

  it('starts an email challenge under the shared and per-address rate limits', async () => {
    (startCustomEmailSignIn as jest.Mock).mockResolvedValue(id);
    const response = await handler(event({ action: 'begin', email: 'reader@example.org' })) as { statusCode: number; body: string; headers: Record<string, string> };
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ challengeId: id });
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(consumeRateLimit).toHaveBeenCalledWith('magic_begin_email', 'email-hash', 3, 3600000);
  });

  it('validates and rate-limits link redemption', async () => {
    (completeCustomEmailSignIn as jest.Mock).mockResolvedValue({ accessToken: 'access', expiresIn: 3600 });
    const token = 'a'.repeat(43);
    const response = await handler(event({ action: 'verify', challengeId: id, kind: 'link', proof: token })) as { statusCode: number };
    expect(response.statusCode).toBe(200);
    expect(completeCustomEmailSignIn).toHaveBeenCalledWith(id, 'link', token);
    expect((await handler(event({ action: 'verify', challengeId: id, kind: 'link', proof: 'bad' })) as { statusCode: number }).statusCode).toBe(400);
  });

  it('returns a generic non-cacheable client error for an invalid or expired proof', async () => {
    (completeCustomEmailSignIn as jest.Mock).mockRejectedValue(new InvalidLoginProofError());
    const response = await handler(event({ action: 'verify', challengeId: id, kind: 'code', proof: '12345678' })) as { statusCode: number; body: string; headers: Record<string, string> };
    expect(response.statusCode).toBe(400);
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(response.body)).toEqual({ error: 'Invalid or expired sign-in code or link.' });
    expect(response.body).not.toContain('12345678');
  });

  it('does not log a link proof or email when a dependency fails', async () => {
    const proof = 'a'.repeat(43);
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      (completeCustomEmailSignIn as jest.Mock).mockRejectedValue(new Error(`sensitive ${proof} reader@example.org`));
      const response = await handler(event({ action: 'verify', challengeId: id, kind: 'link', proof })) as { statusCode: number; body: string };
      expect(response.statusCode).toBe(500);
      const output = JSON.stringify(errorLog.mock.calls);
      expect(output).not.toContain(proof);
      expect(output).not.toContain('reader@example.org');
      expect(response.body).not.toContain(proof);
    } finally {
      errorLog.mockRestore();
    }
  });

  it('keeps the new route disabled by default', async () => {
    delete process.env.MAGIC_LOGIN_ENABLED;
    expect((await handler(event({ action: 'begin', email: 'reader@example.org' })) as { statusCode: number }).statusCode).toBe(404);
  });
});

describe('token issuance endpoint', () => {
  beforeEach(() => { jest.resetAllMocks(); (tokenEncryptionKey as jest.Mock).mockImplementation(async () => process.env.TOKEN_ENCRYPTION_KEY); });

  it('only reveals the authenticated owner token and marks the response no-store', async () => {
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64url');
    (requireCognitoUser as jest.Mock).mockResolvedValue('owner');
    (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true });
    (getUserProfile as jest.Mock).mockResolvedValue({ apiKeyId: createHash('sha256').update('secret').digest('hex'), encryptedApiKey: encryptUserToken('secret', 'owner', process.env.TOKEN_ENCRYPTION_KEY) });
    const response = await handler({ ...request, requestContext: { ...request.requestContext, http: { ...request.requestContext.http, method: 'GET' } } }) as { statusCode: number; body: string; headers: Record<string, string> };
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).key).toBe('secret');
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(getUserProfile).toHaveBeenCalledWith('owner', true);
    delete process.env.TOKEN_ENCRYPTION_KEY;
  });

  it('does not reveal ciphertext bound to a different account', async () => {
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64url');
    (requireCognitoUser as jest.Mock).mockResolvedValue('other-user');
    (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true });
    (getUserProfile as jest.Mock).mockResolvedValue({ apiKeyId: 'id', encryptedApiKey: encryptUserToken('private', 'owner', process.env.TOKEN_ENCRYPTION_KEY) });
    const response = await handler({ ...request, requestContext: { ...request.requestContext, http: { ...request.requestContext.http, method: 'GET' } } }) as { statusCode: number; body: string };
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('private');
    delete process.env.TOKEN_ENCRYPTION_KEY;
  });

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
  it('rejects invalid user time zones before running chat', async () => {
    const chatRequest = {
      ...request, rawPath: '/v1/chat', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Today articles', timeZone: 'Not/AZone' }),
    } as APIGatewayProxyEventV2;
    const response = await handler(chatRequest) as { statusCode: number };
    expect(response.statusCode).toBe(400);
    expect(handleChat).not.toHaveBeenCalled();
  });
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

describe('confidential Cognito email broker', () => {
  beforeEach(() => { jest.resetAllMocks(); process.env.COGNITO_BROKER_ENABLED = 'true'; (normalizeEmail as jest.Mock).mockImplementation(value => value); (emailRateIdentity as jest.Mock).mockReturnValue('hash'); (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true }); });
  afterEach(() => { delete process.env.COGNITO_BROKER_ENABLED; });
  const eventFor = (body: object) => ({ ...request, rawPath: '/v1/auth/email', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as APIGatewayProxyEventV2;
  it('rejects unsupported actions before invoking Cognito', async () => {
    const response = await handler(eventFor({ action: 'password', email: 'reader@example.com' })) as { statusCode: number };
    expect(response.statusCode).toBe(400);
    expect(startEmailSignIn).not.toHaveBeenCalled();
  });
  it('requires a well-formed code and session before verifying', async () => {
    const response = await handler(eventFor({ action: 'verify', email: 'reader@example.com', code: 'abc', session: 's' })) as { statusCode: number };
    expect(response.statusCode).toBe(400);
    expect(verifyEmailSignIn).not.toHaveBeenCalled();
  });
  it('applies all rate limits and returns a no-store email challenge', async () => {
    (startEmailSignIn as jest.Mock).mockResolvedValue('opaque-session');
    const response = await handler(eventFor({ action: 'begin', email: 'reader@example.com' })) as { statusCode: number; headers: Record<string, string>; body: string };
    expect(response.statusCode).toBe(200);
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(response.body)).toEqual({ session: 'opaque-session' });
    expect(consumeRateLimit).toHaveBeenCalledTimes(3);
  });
});

describe('email verification endpoints', () => {
  const emailRequest = {
    ...request, rawPath: '/v1/token/email/request', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'reader@example.com', language: 'en' }),
  } as APIGatewayProxyEventV2;
  beforeEach(() => {
    jest.resetAllMocks();
    (normalizeEmail as jest.Mock).mockImplementation(value => value);
    (emailRateIdentity as jest.Mock).mockReturnValue('email-hash');
    process.env.EMAIL_TOKEN_ENABLED = 'true';
  });
  afterEach(() => { delete process.env.EMAIL_TOKEN_ENABLED; });

  it('keeps the endpoint disabled until explicitly configured', async () => {
    delete process.env.EMAIL_TOKEN_ENABLED;
    expect((await handler(emailRequest) as { statusCode: number }).statusCode).toBe(404);
    expect(sendVerificationCode).not.toHaveBeenCalled();
  });

  it('applies IP, global and address limits before sending a code', async () => {
    (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true });
    (sendVerificationCode as jest.Mock).mockResolvedValue('b1dc64e7-ffea-4af7-a6a1-aed276aeb532');
    const response = await handler(emailRequest) as { statusCode: number; body: string };
    expect(response.statusCode).toBe(202);
    expect(consumeRateLimit).toHaveBeenCalledTimes(3);
    expect(sendVerificationCode).toHaveBeenCalledWith('reader@example.com', 'en');
    expect(JSON.parse(response.body)).not.toHaveProperty('alreadyIssued');
  });

  it('does not verify a code when an address limit is exceeded', async () => {
    (consumeRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: true }).mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: false, resetAt: Date.now() + 60000 });
    const verifyRequest = { ...emailRequest, rawPath: '/v1/token/email/verify', body: JSON.stringify({
      email: 'reader@example.com', code: '12345678', challengeId: 'b1dc64e7-ffea-4af7-a6a1-aed276aeb532', replace: true,
    }) } as APIGatewayProxyEventV2;
    expect((await handler(verifyRequest) as { statusCode: number }).statusCode).toBe(429);
    expect(verifyEmailAndIssue).not.toHaveBeenCalled();
  });
});

describe('MCP OAuth metadata', () => {
  afterEach(() => {
    delete process.env.MCP_OAUTH_ENABLED;
    delete process.env.MCP_OAUTH_RESOURCE;
    delete process.env.MCP_OAUTH_SCOPE;
    delete process.env.COGNITO_USER_POOL_ID;
  });
  const metadataRequest = { ...request, rawPath: '/.well-known/oauth-protected-resource/mcp', requestContext: { ...request.requestContext, http: { ...request.requestContext.http, method: 'GET' } } } as APIGatewayProxyEventV2;
  test('is unavailable while OAuth is disabled', async () => {
    delete process.env.MCP_OAUTH_ENABLED;
    const response = await handler(metadataRequest) as { statusCode: number };
    expect(response.statusCode).toBe(404);
  });
  test('advertises the resource and issuer only when configured', async () => {
    process.env.MCP_OAUTH_ENABLED = 'true';
    process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_Example';
    process.env.MCP_OAUTH_RESOURCE = 'https://api.example.test/mcp';
    process.env.MCP_OAUTH_SCOPE = 'https://api.example.test/mcp/access';
    const response = await handler(metadataRequest) as { statusCode: number; body: string };
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ resource: 'https://api.example.test/mcp', authorization_servers: ['https://cognito-idp.ap-northeast-1.amazonaws.com/ap-northeast-1_Example'] });
  });
});
