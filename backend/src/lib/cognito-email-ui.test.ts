import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

test('requests only email OTP and sends the verification code in the challenge', async () => {
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ session: 'session' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'access', expiresIn: 3600 }) });
  const scope: any = { window: {}, fetch: fetchMock };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/cognito-email.js'), 'utf8'), scope);
  const client = new scope.window.CognitoEmailAuth();
  await client.begin('reader@example.com');
  await client.verify('123456');
  const begin = JSON.parse(fetchMock.mock.calls[0][1].body);
  const verify = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(begin.action).toBe('begin');
  expect(verify.action).toBe('verify');
  expect(verify.code).toBe('123456');
  expect(verify.session).toBe('session');
  expect(client.session).toBe('');
});

test('refuses an unexpected Cognito challenge', async () => {
  const scope: any = { window: {}, fetch: jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) }) };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/cognito-email.js'), 'utf8'), scope);
  const client = new scope.window.CognitoEmailAuth();
  await expect(client.begin('reader@example.com')).rejects.toThrow('Email OTP unavailable');
});
