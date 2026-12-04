import { CognitoJwtVerifier } from 'aws-jwt-verify';

/** Cognito-issued, resource-bound access tokens for MCP. This is not yet wired to production. */
export interface McpOAuthOptions {
  userPoolId: string;
  audience: string;
  requiredScope: string;
}

type TokenVerifier = { verify(token: string): Promise<unknown> };

export function createMcpOAuthAuthenticator(options: McpOAuthOptions, injectedVerifier?: TokenVerifier) {
  if (!options.userPoolId || !options.audience || !options.requiredScope) throw new Error('Incomplete MCP OAuth configuration');
  // Registered OAuth clients have distinct client IDs. Verify the issuer, signature,
  // access-token type, resource audience, and scope instead of trusting any client ID.
  const verifier = injectedVerifier || CognitoJwtVerifier.create({ userPoolId: options.userPoolId, tokenUse: 'access', clientId: null });
  return async (token: string): Promise<string | null> => {
    if (!token || token.length > 8192) return null;
    try {
      const payload = await verifier.verify(token);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
      const claims = payload as Record<string, unknown>;
      const audience = claims.aud;
      if (!(audience === options.audience || (Array.isArray(audience) && audience.includes(options.audience)))) return null;
      if (typeof claims.scope !== 'string' || !claims.scope.split(/\s+/).includes(options.requiredScope)) return null;
      if (typeof claims.exp !== 'number' || claims.exp <= Date.now() / 1000) return null;
      if (typeof claims.client_id !== 'string' || !claims.client_id || typeof claims.sub !== 'string' || !claims.sub) return null;
      return claims.sub;
    } catch {
      return null;
    }
  };
}
