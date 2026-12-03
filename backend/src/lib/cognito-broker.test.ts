import { CognitoIdentityProviderClient, DescribeUserPoolClientCommand, InitiateAuthCommand, RespondToAuthChallengeCommand, SignUpCommand } from '@aws-sdk/client-cognito-identity-provider';
import { canonicalCognitoEmail, signUpWithEmail, startEmailSignIn, verifyEmailSignIn, tokenEncryptionKey, loginProofKey } from './cognito-broker.js';

test('collapses Gmail dot and plus aliases for one account', () => {
  expect(canonicalCognitoEmail('First.Last+alias@gmail.com')).toBe('firstlast@gmail.com');
  expect(canonicalCognitoEmail('reader+tag@example.com')).toBe('reader+tag@example.com');
});

test('uses a confidential client and permits only the email OTP challenge', async () => {
  process.env.COGNITO_USER_POOL_ID = 'ap-northeast-1_pool';
  process.env.COGNITO_CLIENT_ID = 'client';
  const send = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  send.mockResolvedValueOnce({ UserPoolClient: { ClientSecret: 'a-test-secret-not-a-credential' } });
  send.mockResolvedValueOnce({ ChallengeName: 'EMAIL_OTP', Session: 'challenge' });
  send.mockResolvedValueOnce({ AuthenticationResult: { AccessToken: 'access', ExpiresIn: 3600, RefreshToken: 'must-not-be-returned' } });
  expect(await startEmailSignIn('reader@example.com')).toBe('challenge');
  expect(send.mock.calls[0][0]).toBeInstanceOf(DescribeUserPoolClientCommand);
  expect(send.mock.calls[1][0]).toBeInstanceOf(InitiateAuthCommand);
  expect(send.mock.calls[1][0].input.AuthParameters.PREFERRED_CHALLENGE).toBe('EMAIL_OTP');
  const response = await verifyEmailSignIn('reader@example.com', '123456', 'challenge');
  expect(send.mock.calls[2][0]).toBeInstanceOf(RespondToAuthChallengeCommand);
  expect(send.mock.calls[2][0].input.ChallengeName).toBe('EMAIL_OTP');
  expect(response).toEqual({ accessToken: 'access', expiresIn: 3600 });
  expect(await tokenEncryptionKey()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(await loginProofKey()).not.toBe(await tokenEncryptionKey());
  send.mockResolvedValueOnce({ UserConfirmed: false });
  await signUpWithEmail('reader@example.com');
  expect(send.mock.calls[3][0]).toBeInstanceOf(SignUpCommand);
  expect(send.mock.calls[3][0].input.Password).toBeUndefined();
  expect(send.mock.calls[3][0].input.SecretHash).toEqual(expect.any(String));
  send.mockRestore();
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
});
