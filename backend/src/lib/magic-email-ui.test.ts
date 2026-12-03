import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

test('redeems a code or link without exposing the Cognito session to the browser', async () => {
  const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  const fetchMock = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ challengeId: id }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'access', expiresIn: 3600 }) });
  const scope: any = { window: {}, fetch: fetchMock };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/magic-email.js'), 'utf8'), scope);
  const client = new scope.window.MagicEmailAuth();
  await client.begin(' reader@example.org ');
  await client.verify('link', 'a'.repeat(43));
  const body = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(body).toEqual({ action: 'verify', challengeId: id, kind: 'link', proof: 'a'.repeat(43) });
  expect(client.challengeId).toBe('');
});

test('preserves a rejected challenge so the user can correct a code', async () => {
  const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  const fetchMock = jest.fn().mockResolvedValueOnce({ ok: false, status: 400 });
  const scope: any = { window: {}, fetch: fetchMock };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/magic-email.js'), 'utf8'), scope);
  const client = new scope.window.MagicEmailAuth();
  client.challengeId = id;
  await expect(client.verify('code', '12345678')).rejects.toMatchObject({ status: 400 });
  expect(client.challengeId).toBe(id);
});

test('after resend, code entry is sent against the newest challenge', async () => {
  const first = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  const second = '9aa1a754-6de4-4bfc-b61e-a0d78e46c508';
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ challengeId: first }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ challengeId: second }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'access', expiresIn: 3600 }) });
  const scope: any = { window: {}, fetch: fetchMock };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/magic-email.js'), 'utf8'), scope);
  const client = new scope.window.MagicEmailAuth();
  await client.begin('reader@example.org');
  await client.begin('reader@example.org');
  await client.verify('code', '12345678');
  expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({ challengeId: second, kind: 'code' });
});

test('retries a link briefly if its server session is still being stored', async () => {
  const fetchMock = jest.fn().mockResolvedValueOnce({ ok: false, status: 409 }).mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'access', expiresIn: 3600 }) });
  const scope: any = { window: {}, fetch: fetchMock, setTimeout: (callback: () => void) => callback() };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/magic-email.js'), 'utf8'), scope);
  const client = new scope.window.MagicEmailAuth();
  client.challengeId = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  expect(await client.verify('link', 'a'.repeat(43))).toMatchObject({ AccessToken: 'access' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
