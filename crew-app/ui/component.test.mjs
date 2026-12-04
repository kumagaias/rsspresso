import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';

async function mount() {
  const state = [];
  let position = 0;
  const calls = [];
  const react = {
    createElement(type, props, ...children) { return { type, props: props || {}, children }; },
    useState(initial) {
      const index = position++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = value; }];
    },
  };
  const context = createContext({});
  const reactModule = new SyntheticModule(['default', 'useState'], function () {
    this.setExport('default', react);
    this.setExport('useState', react.useState);
  }, { context });
  const sdkModule = new SyntheticModule(['useChatLauncher'], function () {
    this.setExport('useChatLauncher', () => ({ openChat: draft => calls.push(draft) }));
  }, { context });
  const agentsModule = new SourceTextModule(await readFile(new URL('./agents.mjs', import.meta.url), 'utf8'), { context });
  const ui = new SourceTextModule(await readFile(new URL('./index.mjs', import.meta.url), 'utf8'), { context });
  await ui.link(specifier => ({ react: reactModule, '@kirocrew/app-sdk': sdkModule, './agents.mjs': agentsModule })[specifier]);
  await ui.evaluate();
  const render = () => { position = 0; return ui.namespace.default(); };
  return { render, calls };
}

function find(node, type) {
  if (node?.type === type) return node;
  for (const child of node?.children || []) {
    for (const nested of Array.isArray(child) ? child : [child]) {
      const result = find(nested, type);
      if (result) return result;
    }
  }
  return undefined;
}

test('the selected specialist receives the subject in an unsent draft', async () => {
  const { render, calls } = await mount();
  let view = render();
  find(view, 'select').props.onChange({ target: { value: 'feed-curator' } });
  view = render();
  find(view, 'input').props.onChange({ target: { value: 'SRE' } });
  view = render();
  await find(view, 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].agent, 'feed-curator');
  assert.equal(calls[0].autoSend, false);
  assert.match(calls[0].message, /SRE/);
});

test('an empty subject cannot open a chat', async () => {
  const { render, calls } = await mount();
  await find(render(), 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(calls.length, 0);
});
