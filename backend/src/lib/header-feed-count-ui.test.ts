import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

test('uses the active count for the header and catalog event, then updates on language change', async () => {
  const label = { hidden: true, textContent: '' };
  const handlers: Record<string, () => void> = {};
  const dispatchEvent = jest.fn();
  const scope: any = {
    document: { getElementById: () => label, addEventListener: (name: string, fn: () => void) => { handlers[name] = fn; }, dispatchEvent },
    RsspressoI18n: { language: 'en', t: (_: string, vars: { count: string }) => `${vars.count} active feeds` },
    Intl, Number, CustomEvent: class { constructor(public type: string, public detail: any) {} },
    fetch: jest.fn(async () => ({ ok: true, json: async () => ({ count: 2584 }) })),
  };
  runInNewContext(readFileSync(join(process.cwd(), '../frontend/header-feed-count.js'), 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  expect(label).toEqual({ hidden: false, textContent: '2,584 active feeds' });
  expect(dispatchEvent).toHaveBeenCalledTimes(1);
  scope.RsspressoI18n.t = (_: string, vars: { count: string }) => `稼働中 ${vars.count} 件`;
  handlers['rsspresso:language']();
  expect(label.textContent).toBe('稼働中 2,584 件');
});
