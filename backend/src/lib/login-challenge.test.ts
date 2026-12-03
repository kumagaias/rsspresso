import { handleLoginChallenge, type ChallengeEvent } from './login-challenge.js';
import { docClient } from './dynamodb.js';
import { ses } from './email-token.js';
import { consumeLoginProof } from './login-proof-store.js';

jest.mock('./cognito-broker.js', () => ({ loginProofKey: jest.fn().mockResolvedValue('pepper') }));
jest.mock('./dynamodb.js', () => ({ docClient: { send: jest.fn().mockResolvedValue({}) } }));
jest.mock('./email-token.js', () => ({ ses: { send: jest.fn().mockResolvedValue({}) } }));
jest.mock('./login-proof-store.js', () => ({ consumeLoginProof: jest.fn().mockResolvedValue(true) }));

function event(triggerSource: string, request: ChallengeEvent['request'] = {}): ChallengeEvent {
  return { triggerSource, request, response: {}, userName: 'user' };
}
beforeEach(() => jest.clearAllMocks());

test('issues Cognito tokens only after a successful custom challenge', async () => {
  expect((await handleLoginChallenge(event('DefineAuthChallenge_Authentication'))).response).toMatchObject({ challengeName: 'CUSTOM_CHALLENGE', issueTokens: false });
  expect((await handleLoginChallenge(event('DefineAuthChallenge_Authentication', { session: [{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: true }] }))).response.issueTokens).toBe(true);
  expect((await handleLoginChallenge(event('DefineAuthChallenge_Authentication', { session: [{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }] }))).response.failAuthentication).toBe(true);
});

test('stores only proof hashes and sends the code and fragment link together', async () => {
  const result = await handleLoginChallenge(event('CreateAuthChallenge_Authentication', { userAttributes: { email: 'reader@example.org' } }));
  const stored = (docClient.send as jest.Mock).mock.calls[0][0].input.Item;
  const body = (ses.send as jest.Mock).mock.calls[0][0].input.Content.Simple.Body.Text.Data;
  expect(body).toMatch(/sign-in code: \d{8}/);
  expect(body).toMatch(/\/account#login=[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}/);
  expect(stored.codeHash).toMatch(/^[a-f0-9]{64}$/);
  expect(stored.linkHash).toMatch(/^[a-f0-9]{64}$/);
  expect(JSON.stringify(stored)).not.toContain(body.match(/sign-in code: (\d{8})/)[1]);
  expect(result.response.privateChallengeParameters).toEqual(result.response.publicChallengeParameters);
});

test('does not send a message to unknown Cognito users', async () => {
  await handleLoginChallenge(event('CreateAuthChallenge_Authentication', { userNotFound: true, userAttributes: { email: 'reader@example.org' } }));
  expect(ses.send).not.toHaveBeenCalled();
});

test('fails the challenge if storage fails before attempting to send email', async () => {
  (docClient.send as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));
  await expect(handleLoginChallenge(event('CreateAuthChallenge_Authentication', { userAttributes: { email: 'reader@example.org' } }))).rejects.toThrow('storage unavailable');
  expect(ses.send).not.toHaveBeenCalled();
});

test('fails the challenge if email delivery cannot be initiated', async () => {
  (ses.send as jest.Mock).mockRejectedValueOnce(new Error('delivery unavailable'));
  await expect(handleLoginChallenge(event('CreateAuthChallenge_Authentication', { userAttributes: { email: 'reader@example.org' } }))).rejects.toThrow('delivery unavailable');
});

test('never accepts a proof for a user Cognito reports as unknown', async () => {
  const result = await handleLoginChallenge(event('VerifyAuthChallengeResponse_Authentication', { userNotFound: true, privateChallengeParameters: { challengeId: 'id' }, challengeAnswer: 'link:proof' }));
  expect(result.response.answerCorrect).toBe(false);
  expect(consumeLoginProof).not.toHaveBeenCalled();
});

test('routes link proof to the one-time verifier', async () => {
  const result = await handleLoginChallenge(event('VerifyAuthChallengeResponse_Authentication', { privateChallengeParameters: { challengeId: 'id' }, challengeAnswer: 'link:proof' }));
  expect(consumeLoginProof).toHaveBeenCalledWith('id', 'proof', 'link', 'pepper');
  expect(result.response.answerCorrect).toBe(true);
});
