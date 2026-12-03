import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

test('removes the link fragment before requesting auth configuration and redeems it', async () => {
  const id = 'f0771a75-df6e-4e1f-ac8a-dd1dec6552a8';
  const proof = 'a'.repeat(43);
  const events: string[] = [];
  const elements = new Map<string, any>();
  const element = (name: string) => {
    if (!elements.has(name)) elements.set(name, { hidden: false, value: '', textContent: '', addEventListener: jest.fn(), querySelectorAll: () => [], focus: jest.fn() });
    return elements.get(name);
  };
  const magic = { challengeId: '', verify: jest.fn(async () => { events.push('verify'); return { AccessToken: 'access', ExpiresIn: 3600 }; }) };
  const scope: any = {
    window: { location: { hash: `#login=${id}.${proof}`, pathname: '/account', search: '' } },
    history: { replaceState: jest.fn(() => events.push('remove-fragment')) },
    document: { getElementById: element, addEventListener: jest.fn() },
    RsspressoI18n: { t: (key: string) => key },
    CognitoEmailAuth: function () {},
    MagicEmailAuth: function () { return magic; },
    fetch: jest.fn(async (url: string) => {
      events.push(url);
      return { ok: true, json: async () => url === '/v1/auth/config' ? { enabled: true, magicLoginEnabled: true } : { hasKey: false } };
    }),
    navigator: {}, Date,
  };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/account.js'), 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  expect(events[0]).toBe('remove-fragment');
  expect(events).toEqual(['remove-fragment', '/v1/auth/config', 'verify', '/v1/keys']);
  expect(scope.history.replaceState).toHaveBeenCalledWith(null, '', '/account');
  expect(magic.verify).toHaveBeenCalledWith('link', proof);
  expect(element('authenticated-view').hidden).toBe(false);
});

test('returning to sign-in clears the previous challenge and Cognito session', async () => {
  const elements = new Map<string, any>();
  const element = (name: string) => {
    if (!elements.has(name)) elements.set(name, { hidden: false, value: '', textContent: '', handlers: {}, addEventListener(type: string, listener: Function) { this.handlers[type] = listener; }, querySelectorAll: () => [], focus: jest.fn() });
    return elements.get(name);
  };
  const magic = { challengeId: '' };
  const cognito = { session: '', username: '' };
  const scope: any = {
    window: { location: { hash: '', pathname: '/account', search: '' } }, history: { replaceState: jest.fn() },
    document: { getElementById: element, addEventListener: jest.fn() }, RsspressoI18n: { t: (key: string) => key },
    CognitoEmailAuth: function () { return cognito; }, MagicEmailAuth: function () { return magic; },
    fetch: jest.fn(async () => ({ ok: true, json: async () => ({ enabled: true, magicLoginEnabled: true }) })), navigator: {}, Date,
  };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/account.js'), 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  expect(element('account-status').textContent).toBe('');
  magic.challengeId = 'old-challenge'; cognito.session = 'old-session'; cognito.username = 'reader@example.org';
  element('account-back').handlers.click();
  expect(magic.challengeId).toBe('');
  expect(cognito.session).toBe('');
  expect(cognito.username).toBe('');
  expect(element('code-form').hidden).toBe(true);
});
