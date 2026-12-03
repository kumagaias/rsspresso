import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { docClient } from './dynamodb.js';
import { completeCustomEmailSignIn, startCustomEmailSignIn } from './cognito-broker.js';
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
  await expect(completeCustomEmailSignIn(id, 'code', '12345678')).rejects.toThrow('Invalid authentication challenge');
});

test('wrong code does not submit or invalidate the Cognito session', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'client';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  db.mockResolvedValueOnce({ Item: { encryptedSession: 'unused', expiresAt: Date.now() + 5000 } });
  (checkLoginProof as jest.Mock).mockResolvedValueOnce(false);
  await expect(completeCustomEmailSignIn(id, 'code', '00000000')).rejects.toThrow('Invalid authentication challenge');
  expect(send).not.toHaveBeenCalled();
  send.mockRestore();
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
});
