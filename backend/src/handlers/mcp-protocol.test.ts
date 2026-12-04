import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handleMcp } from './mcp.js';
import { authenticate } from '../lib/auth.js';
import { authenticateOAuthToken } from '../lib/mcp-oauth-runtime.js';
import { checkRateLimit, consumeRateLimit } from '../lib/rateLimit.js';
import { handleGetInterests } from './digest.js';

jest.mock('./discover.js', () => ({}));
jest.mock('./digest.js', () => ({ handleGetInterests: jest.fn() }));
jest.mock('./catalog.js', () => ({}));
jest.mock('./health.js', () => ({}));
jest.mock('./chat.js', () => ({}));
jest.mock('./articles.js', () => ({}));
jest.mock('../lib/mcp-oauth-runtime.js', () => ({ authenticateOAuthToken: jest.fn() }));
jest.mock('../lib/auth.js', () => ({ authenticate: jest.fn() }));
jest.mock('../lib/rateLimit.js', () => ({ consumeRateLimit: jest.fn(), checkRateLimit: jest.fn() }));

function event(body: object, auth = 'Bearer test-key'): APIGatewayProxyEventV2 {
  return { headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body), requestContext: { http: { sourceIp: '127.0.0.1' } } } as unknown as APIGatewayProxyEventV2;
}
beforeEach(() => {
  (consumeRateLimit as jest.Mock).mockResolvedValue({ allowed: true });
  (checkRateLimit as jest.Mock).mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 1000 });
  (authenticate as jest.Mock).mockResolvedValue('user-1');
});

test('negotiates a streamable HTTP protocol version', async () => {
  const result = await handleMcp(event({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })) as { statusCode: number; body: string };
  expect(result.statusCode).toBe(200);
  expect(JSON.parse(result.body).result.protocolVersion).toBe('2025-03-26');
});

test('accepts the authenticated initialized notification without a response body', async () => {
  const result = await handleMcp(event({ jsonrpc: '2.0', method: 'notifications/initialized' })) as { statusCode: number; body: string };
  expect(result.statusCode).toBe(202);
  expect(result.body).toBe('');
});

test('does not accept notifications without authentication', async () => {
  const result = await handleMcp(event({ jsonrpc: '2.0', method: 'notifications/initialized' }, '')) as { statusCode: number };
  expect(result.statusCode).toBe(401);
});


describe('opt-in OAuth handshake', () => {
  beforeEach(() => {
    process.env.MCP_OAUTH_ENABLED = 'true';
    process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_Example';
    process.env.MCP_OAUTH_RESOURCE = 'https://api.example.test/mcp';
    process.env.MCP_OAUTH_SCOPE = 'https://api.example.test/mcp/access';
  });
  afterEach(() => {
    delete process.env.MCP_OAUTH_ENABLED;
    delete process.env.MCP_OAUTH_RESOURCE;
    delete process.env.MCP_OAUTH_SCOPE;
    delete process.env.COGNITO_USER_POOL_ID;
  });
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize' };

  test('challenges unauthenticated initialization with protected-resource metadata', async () => {
    const result = await handleMcp(event(init, '')) as { statusCode: number; headers: Record<string, string> };
    expect(result.statusCode).toBe(401);
    expect(result.headers['WWW-Authenticate']).toContain('https://api.example.test/.well-known/oauth-protected-resource/mcp');
  });
  test('preserves legacy API-key authentication', async () => {
    const result = await handleMcp(event(init, 'Bearer existing-key')) as { statusCode: number };
    expect(result.statusCode).toBe(200);
    expect(authenticate).toHaveBeenCalledWith('existing-key');
  });
  test('uses the OAuth verifier for a JWT and rejects invalid tokens', async () => {
    (authenticateOAuthToken as jest.Mock).mockResolvedValueOnce('user-2').mockResolvedValueOnce(null);
    expect((await handleMcp(event(init, 'Bearer jwt.header.signature')) as { statusCode: number }).statusCode).toBe(200);
    expect((await handleMcp(event(init, 'Bearer bad.header.signature')) as { statusCode: number }).statusCode).toBe(401);
  });
  test('verifies every OAuth tool call and passes its subject to user-scoped handlers', async () => {
    const verifier = authenticateOAuthToken as jest.Mock;
    verifier.mockReset().mockResolvedValueOnce('user-1').mockResolvedValueOnce('user-2').mockResolvedValueOnce(null);
    const interests = handleGetInterests as jest.Mock;
    interests.mockReset().mockResolvedValue({ keywords: [] });
    const call = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_interests', arguments: {} } };
    expect((await handleMcp(event(call, 'Bearer one.header.signature')) as { statusCode: number }).statusCode).toBe(200);
    expect((await handleMcp(event(call, 'Bearer two.header.signature')) as { statusCode: number }).statusCode).toBe(200);
    expect((await handleMcp(event(call, 'Bearer expired.header.signature')) as { statusCode: number }).statusCode).toBe(401);
    expect(interests.mock.calls).toEqual([['user-1'], ['user-2']]);
    expect(verifier).toHaveBeenCalledTimes(3);
  });
});
