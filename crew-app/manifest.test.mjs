import { strict as assert } from 'node:assert';
import { readFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { agents } from './ui/agents.mjs';

const root = dirname(fileURLToPath(import.meta.url));

test('each UI specialist has an installed agent and skill', async () => {
  const manifest = JSON.parse(await readFile(join(root, 'app.json'), 'utf8'));
  const definitions = await Promise.all(manifest.agents.map(async path => JSON.parse(await readFile(join(root, path), 'utf8'))));
  assert.deepEqual(new Set(definitions.map(agent => agent.name)), new Set(agents.map(agent => agent.id)));
  for (const agent of definitions) {
    assert.ok(agent.tools.includes('@rsspresso'));
    assert.ok(manifest.skills.includes(`skills/${agent.name}`));
    await access(join(root, 'skills', agent.name, 'SKILL.md'));
  }
  await access(join(root, 'ui', manifest.ui.entry));
});
