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
