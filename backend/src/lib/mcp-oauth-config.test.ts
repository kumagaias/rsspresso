import { mcpOAuthSettings, mcpProtectedResourceMetadata } from './mcp-oauth-config.js';

const original = { ...process.env };
afterEach(() => { process.env = { ...original }; });

test('is disabled by default', () => {
  delete process.env.MCP_OAUTH_ENABLED;
  expect(mcpOAuthSettings()).toBeNull();
});

test('fails closed on incomplete or unsafe configuration', () => {
  process.env.MCP_OAUTH_ENABLED = 'true';
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_Example';
  process.env.MCP_OAUTH_SCOPE = 'https://api.example.test/mcp/access';
  for (const resource of ['', 'http://example.test/mcp', 'https://api.example.test/mcp?x=1', 'https://u:p@api.example.test/mcp']) {
    process.env.MCP_OAUTH_RESOURCE = resource;
    expect(() => mcpOAuthSettings()).toThrow();
  }
});

test('advertises the correct protected resource and Cognito issuer', () => {
  process.env.MCP_OAUTH_ENABLED = 'true';
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_Example';
  process.env.MCP_OAUTH_RESOURCE = 'https://api.example.test/mcp';
  process.env.MCP_OAUTH_SCOPE = 'https://api.example.test/mcp/access';
  const settings = mcpOAuthSettings()!;
  expect(settings.metadataUrl).toBe('https://api.example.test/.well-known/oauth-protected-resource/mcp');
  expect(mcpProtectedResourceMetadata(settings)).toMatchObject({ resource: settings.resource, authorization_servers: ['https://cognito-idp.ap-northeast-1.amazonaws.com/ap-northeast-1_Example'], scopes_supported: [settings.scope] });
});
