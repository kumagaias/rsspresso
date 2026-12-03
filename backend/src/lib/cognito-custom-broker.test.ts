import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { docClient } from './dynamodb.js';
import { completeCustomEmailSignIn, startCustomEmailSignIn, tokenEncryptionKey, loginProofKey, LoginChallengePendingError } from './cognito-broker.js';
import { decryptUserToken } from './token-vault.js';
import { checkLoginProof } from './login-proof-store.js';

jest.mock('./dynamodb.js', () => ({ docClient: { send: jest.fn() } }));
jest.mock('./login-proof-store.js', () => ({ checkLoginProof: jest.fn().mockResolvedValue(true) }));
const db = docClient.send as jest.Mock;
const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';

test('keeps a challenge-bound encrypted Cognito session and redeems a link through Cognito', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'client';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  send.mockResolvedValueOnce({ UserPoolClient: { ClientSecret: 'test-secret' } });
  send.mockResolvedValueOnce({ ChallengeName: 'CUSTOM_CHALLENGE', Session: 'private-cognito-session', ChallengeParameters: { challengeId: id } });
  db.mockResolvedValueOnce({});
  expect(await startCustomEmailSignIn('reader@example.org')).toBe(id);
  const encrypted = db.mock.calls[0][0].input.ExpressionAttributeValues[':session'];
  expect(encrypted).not.toContain('private-cognito-session');
  expect(encrypted).not.toContain('reader@example.org');
  expect(await loginProofKey()).not.toBe(await tokenEncryptionKey());
  expect(() => decryptUserToken(encrypted, `login-session:${id}`, 'a'.repeat(43))).toThrow();
  const apiTokenKey = await tokenEncryptionKey();
  expect(() => decryptUserToken(encrypted, `login-session:${id}`, apiTokenKey)).toThrow();
  expect(send.mock.calls[1][0].input.AuthFlow).toBe('CUSTOM_AUTH');
  db.mockResolvedValueOnce({ Item: { encryptedSession: encrypted, expiresAt: Date.now() + 5000 } });
  send.mockResolvedValueOnce({ AuthenticationResult: { AccessToken: 'access', ExpiresIn: 3600, RefreshToken: 'excluded' } });
  expect(await completeCustomEmailSignIn(id, 'link', 'proof')).toEqual({ accessToken: 'access', expiresIn: 3600 });
  expect(send.mock.calls[2][0].input.ChallengeResponses.ANSWER).toBe('link:proof');
  expect(send.mock.calls[2][0].input.Session).toBe('private-cognito-session');
  send.mockRestore();
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
});

test('refuses an expired challenge before invoking Cognito', async () => {
  db.mockResolvedValueOnce({ Item: { encryptedSession: 'unused', expiresAt: Date.now() - 1 } });
  await expect(completeCustomEmailSignIn(id, 'code', '12345678')).rejects.toThrow('Invalid or expired sign-in proof');
});

test('returns a transient pending error before the Cognito session is attached', async () => {
  db.mockResolvedValueOnce({ Item: { expiresAt: Date.now() + 5000 } });
  await expect(completeCustomEmailSignIn(id, 'link', 'a'.repeat(43))).rejects.toBeInstanceOf(LoginChallengePendingError);
});

test('wrong code does not submit or invalidate the Cognito session', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'client';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  db.mockResolvedValueOnce({ Item: { encryptedSession: 'unused', expiresAt: Date.now() + 5000 } });
  (checkLoginProof as jest.Mock).mockResolvedValueOnce(false);
  await expect(completeCustomEmailSignIn(id, 'code', '00000000')).rejects.toThrow('Invalid or expired sign-in proof');
  expect(send).not.toHaveBeenCalled();
  send.mockRestore();
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
});

test('rejects a Cognito client other than the configured private client', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'other-client';
  process.env.COGNITO_EXPECTED_CLIENT_NAME = 'rsspresso-private-prd';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  send.mockResolvedValueOnce({ UserPoolClient: { ClientName: 'other-client', ClientSecret: 'test-secret' } });
  try {
    await expect(startCustomEmailSignIn('reader@example.org')).rejects.toThrow('Unexpected Cognito client');
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    send.mockRestore();
    delete process.env.COGNITO_USER_POOL_ID;
    delete process.env.COGNITO_CLIENT_ID;
    delete process.env.COGNITO_EXPECTED_CLIENT_NAME;
  }
});

test('does not reuse a cached secret after the expected client policy changes', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'cache-test-client';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  send.mockResolvedValueOnce({ UserPoolClient: { ClientName: 'unexpected', ClientSecret: 'test-secret' } });
  send.mockResolvedValueOnce({ ChallengeName: 'CUSTOM_CHALLENGE', Session: 'session', ChallengeParameters: { challengeId: id } });
  db.mockResolvedValueOnce({});
  send.mockResolvedValueOnce({ UserPoolClient: { ClientName: 'unexpected', ClientSecret: 'test-secret' } });
  try {
    await startCustomEmailSignIn('reader@example.org');
    process.env.COGNITO_EXPECTED_CLIENT_NAME = 'rsspresso-private-prd';
    await expect(startCustomEmailSignIn('reader@example.org')).rejects.toThrow('Unexpected Cognito client');
  } finally {
    send.mockRestore();
    delete process.env.COGNITO_USER_POOL_ID;
    delete process.env.COGNITO_CLIENT_ID;
    delete process.env.COGNITO_EXPECTED_CLIENT_NAME;
  }
});
