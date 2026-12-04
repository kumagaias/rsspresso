import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { agents, draftFor } from './agents.mjs';

test('each specialist opens its own unsent draft with the requested subject', () => {
  for (const agent of agents) {
    const draft = draftFor(agent.id, '  SRE  ');
    assert.equal(draft.agent, agent.id);
    assert.equal(draft.autoSend, false);
    assert.match(draft.message, /SRE/);
    assert.match(draft.message, /Ask before making changes/);
  }
});

test('invalid specialists and subjects cannot launch a draft', () => {
  assert.equal(draftFor('other', 'SRE'), null);
  assert.equal(draftFor('rss-rescue', '  '), null);
  assert.equal(draftFor('rss-rescue', 'a'.repeat(2049)), null);
  assert.equal(draftFor('rss-rescue', null), null);
});
