import { createSign, generateKeyPairSync } from 'node:crypto';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { createMcpOAuthAuthenticator } from './mcp-oauth-auth.js';

const pool = 'ap-northeast-1_Example';
const issuer = `https://cognito-idp.ap-northeast-1.amazonaws.com/${pool}`;
const audience = 'https://api.example.test/mcp';
const scope = 'https://api.example.test/mcp/access';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', use: 'sig', alg: 'RS256', kty: 'RSA' };
const verifier = CognitoJwtVerifier.create({ userPoolId: pool, tokenUse: 'access', clientId: null });
verifier.cacheJwks({ keys: [publicJwk] });
const authenticate = createMcpOAuthAuthenticator({ userPoolId: pool, audience, requiredScope: scope }, verifier);
function jwt(changes: Record<string, unknown> = {}, signer = privateKey): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const head = encode({ alg: 'RS256', kid: 'test-key', typ: 'JWT' });
  const body = encode({ iss: issuer, token_use: 'access', sub: 'user-1', client_id: 'client-1', aud: audience, scope, exp: Math.floor(Date.now() / 1000) + 300, ...changes });
  const sign = createSign('RSA-SHA256'); sign.update(`${head}.${body}`); sign.end();
  return `${head}.${body}.${sign.sign(signer).toString('base64url')}`;
}

test('accepts a valid signed, resource-bound Cognito access token', async () => {
  await expect(authenticate(jwt())).resolves.toBe('user-1');
});

test.each([
  { aud: 'https://other.example/mcp' }, { scope: 'other' }, { exp: 1 },
  { token_use: 'id' }, { iss: 'https://other.example' }, { sub: '' }, { client_id: '' },
])('rejects wrong or missing claims: %j', async changes => {
  await expect(authenticate(jwt(changes))).resolves.toBeNull();
});

test('rejects a forged signature and malformed token', async () => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  await expect(authenticate(jwt({}, other))).resolves.toBeNull();
  await expect(authenticate('not-a-jwt')).resolves.toBeNull();
});
