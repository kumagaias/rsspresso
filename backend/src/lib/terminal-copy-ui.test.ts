import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(join(process.cwd(), '../frontend/terminal-copy.js'), 'utf8');

test.each(['kiro', 'codex', 'claude'])('copies the current token for %s without displaying it in the example', async client => {
  const token = 'a'.repeat(43);
  let handler: () => Promise<void> = async () => {};
  const code = { textContent: `${client} {{TOKEN}}` };
  const button = { dataset: { accountCli: client }, textContent: '', parentElement: { querySelector: () => code }, addEventListener: (_: string, fn: () => Promise<void>) => { handler = fn; } };
  const writeText = jest.fn().mockResolvedValue(undefined);
  runInNewContext(source, { document: { querySelectorAll: () => [button], getElementById: () => ({ textContent: token }) }, navigator: { clipboard: { writeText } }, RsspressoI18n: { t: (key: string) => key }, setTimeout: () => 0 });
  await handler();
  expect(writeText).toHaveBeenCalledWith(`${client} ${token}`);
  expect(code.textContent).toBe(`${client} {{TOKEN}}`);
});

test('does not copy an unavailable or malformed account token', async () => {
  let handler: () => Promise<void> = async () => {};
  const button = { dataset: { accountCli: 'kiro' }, textContent: '', parentElement: { querySelector: () => ({ textContent: '{{TOKEN}}' }) }, addEventListener: (_: string, fn: () => Promise<void>) => { handler = fn; } };
  const writeText = jest.fn();
  runInNewContext(source, { document: { querySelectorAll: () => [button], getElementById: () => ({ textContent: '' }) }, navigator: { clipboard: { writeText } }, RsspressoI18n: { t: (key: string) => key }, setTimeout: () => 0 });
  await handler();
  expect(writeText).not.toHaveBeenCalled();
  expect(button.textContent).toBe('cliCopyFailed');
});
