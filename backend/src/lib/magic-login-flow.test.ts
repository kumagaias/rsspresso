import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { completeCustomEmailSignIn, startCustomEmailSignIn } from './cognito-broker.js';
import { docClient } from './dynamodb.js';
import { ses } from './email-token.js';
import { handleLoginChallenge } from './login-challenge.js';

jest.mock('./dynamodb.js', () => ({ docClient: { send: jest.fn() } }));
jest.mock('./email-token.js', () => ({ ses: { send: jest.fn() } }));

test.each(['link', 'code'] as const)('a code typo leaves the emailed %s usable, then both proofs reject replay', async method => {
  process.env.COGNITO_USER_POOL_ID = 'pool';
  process.env.COGNITO_CLIENT_ID = 'client';
  let record: Record<string, any> | undefined;
  let body = '';
  const base = { userName: 'reader@example.org', response: {} };
  const db = docClient.send as jest.Mock;
  db.mockImplementation(async command => {
    const input = command.input;
    if (command.constructor.name === 'PutCommand') { record = { ...input.Item }; return {}; }
    if (command.constructor.name === 'GetCommand') return { Item: record ? { ...record } : undefined };
    if (command.constructor.name === 'UpdateCommand') {
      if (!record || record.consumedAt || record.expiresAt <= Date.now() || (input.UpdateExpression.startsWith('ADD') && record.attempts >= 5)) throw Object.assign(new Error('condition'), { name: 'ConditionalCheckFailedException' });
      if (input.UpdateExpression.startsWith('ADD')) record.attempts += 1;
      else if (input.UpdateExpression.includes('encryptedSession')) record.encryptedSession = input.ExpressionAttributeValues[':session'];
      else record.consumedAt = input.ExpressionAttributeValues[':now'];
      return { Attributes: { ...record } };
    }
    throw new Error('Unexpected database call');
  });
  (ses.send as jest.Mock).mockImplementation(async command => { body = command.input.Content.Simple.Body.Text.Data; return {}; });
  const cognito = jest.spyOn(CognitoIdentityProviderClient.prototype, 'send') as jest.Mock;
  cognito.mockImplementation(async command => {
    if (command.constructor.name === 'DescribeUserPoolClientCommand') return { UserPoolClient: { ClientSecret: 'test-secret' } };
    if (command.constructor.name === 'InitiateAuthCommand') {
      const created = await handleLoginChallenge({ ...base, triggerSource: 'CreateAuthChallenge_Authentication', request: { userAttributes: { email: 'reader@example.org' } } });
      return { ChallengeName: 'CUSTOM_CHALLENGE', Session: 'session', ChallengeParameters: created.response.publicChallengeParameters };
    }
    if (command.constructor.name === 'RespondToAuthChallengeCommand') {
      const verified = await handleLoginChallenge({ ...base, triggerSource: 'VerifyAuthChallengeResponse_Authentication', request: { privateChallengeParameters: { challengeId: record?.PK.slice(6) }, challengeAnswer: command.input.ChallengeResponses.ANSWER } });
      return verified.response.answerCorrect ? { AuthenticationResult: { AccessToken: 'access', ExpiresIn: 3600 } } : {};
    }
    throw new Error('Unexpected Cognito call');
  });
  try {
    const id = await startCustomEmailSignIn('reader@example.org');
    const code = body.match(/sign-in code: (\d{8})/)?.[1];
    const token = body.match(/#login=[0-9a-f-]{36}\.([A-Za-z0-9_-]{43})/)?.[1];
    expect(code).toBeDefined();
    expect(token).toBeDefined();
    const wrong = code === '00000000' ? '00000001' : '00000000';
    await expect(completeCustomEmailSignIn(id, 'code', wrong)).rejects.toThrow();
    const proof = method === 'link' ? token! : code!;
    await expect(completeCustomEmailSignIn(id, method, proof)).resolves.toEqual({ accessToken: 'access', expiresIn: 3600 });
    await expect(completeCustomEmailSignIn(id, method === 'link' ? 'code' : 'link', method === 'link' ? code! : token!)).rejects.toThrow();
  } finally {
    cognito.mockRestore();
    delete process.env.COGNITO_USER_POOL_ID;
    delete process.env.COGNITO_CLIENT_ID;
  }
});
