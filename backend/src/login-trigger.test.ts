import { handler } from './login-trigger.js';
import { handleLoginChallenge } from './lib/login-challenge.js';

jest.mock('./lib/login-challenge.js', () => ({ handleLoginChallenge: jest.fn(async event => event) }));
const event = { triggerSource: 'DefineAuthChallenge_Authentication', userName: 'test', request: {}, response: {} };

afterEach(() => {
  jest.clearAllMocks();
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
});

test('rejects trigger events without their Cognito pool and client context', async () => {
  await expect(handler(event)).rejects.toThrow('Missing Cognito context');
  await expect(handler({ ...event, userPoolId: 'pool' })).rejects.toThrow('Missing Cognito context');
  expect(handleLoginChallenge).not.toHaveBeenCalled();
});

test('forwards the Cognito pool and client context to challenge processing', async () => {
  const supplied = { ...event, userPoolId: 'pool', callerContext: { clientId: 'client' } };
  await handler(supplied);
  expect(process.env.COGNITO_USER_POOL_ID).toBe('pool');
  expect(process.env.COGNITO_CLIENT_ID).toBe('client');
  expect(handleLoginChallenge).toHaveBeenCalledWith(supplied);
});
