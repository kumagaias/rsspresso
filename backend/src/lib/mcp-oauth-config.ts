export interface McpOAuthSettings {
  userPoolId: string;
  resource: string;
  issuer: string;
  scope: string;
  metadataUrl: string;
}

/** Opt-in only; incomplete configuration fails closed. */
export function mcpOAuthSettings(): McpOAuthSettings | null {
  if (process.env.MCP_OAUTH_ENABLED !== 'true') return null;
  const userPoolId = process.env.COGNITO_USER_POOL_ID || '';
  const resource = process.env.MCP_OAUTH_RESOURCE || '';
  const scope = process.env.MCP_OAUTH_SCOPE || '';
  const match = /^([a-z]{2}(?:-gov)?-[a-z]+-\d)_[A-Za-z0-9]+$/.exec(userPoolId);
  if (!match || !scope || scope.length > 256) throw new Error('Invalid MCP OAuth configuration');
  let parsed: URL;
  try { parsed = new URL(resource); } catch { throw new Error('Invalid MCP OAuth resource'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/mcp' || parsed.href !== resource) {
    throw new Error('Invalid MCP OAuth resource');
  }
  const issuer = `https://cognito-idp.${match[1]}.amazonaws.com/${userPoolId}`;
  return { userPoolId, resource, issuer, scope, metadataUrl: `${parsed.origin}/.well-known/oauth-protected-resource${parsed.pathname}` };
}

export function mcpProtectedResourceMetadata(settings: McpOAuthSettings) {
  return { resource: settings.resource, authorization_servers: [settings.issuer], scopes_supported: [settings.scope], bearer_methods_supported: ['header'] };
}
