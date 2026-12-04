import { createMcpOAuthAuthenticator } from './mcp-oauth-auth.js';
import type { McpOAuthSettings } from './mcp-oauth-config.js';

let cachedKey = '';
let authenticate: ((token: string) => Promise<string | null>) | undefined;

/** Reuse the verifier's JWKS cache across requests in the same Lambda instance. */
export async function authenticateOAuthToken(token: string, settings: McpOAuthSettings): Promise<string | null> {
  const key = JSON.stringify([settings.userPoolId, settings.resource, settings.scope]);
  if (cachedKey !== key || !authenticate) {
    authenticate = createMcpOAuthAuthenticator({ userPoolId: settings.userPoolId, audience: settings.resource, requiredScope: settings.scope });
    cachedKey = key;
  }
  return authenticate(token);
}
