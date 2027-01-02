import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PUG, isSeparate, record } from '../.agents/skills/cletus-orchestration-efficient/scripts/hello.mjs';

const script = fileURLToPath(new URL('../.agents/skills/cletus-orchestration-efficient/scripts/hello.mjs', import.meta.url));

test('a project is asked about once per space, and not in a space named after it', () => {
  const space = { id: 'sp1', name: 'General Help' }, folder = join(tmpdir(), 'shop');
  assert.equal(isSeparate([], folder, null), false, 'outside Herdr');
  assert.equal(isSeparate([], folder, { id: 'sp2', name: 'Shop' }), false);
  assert.equal(isSeparate([], folder, space), true);
  const list = record([], { folder, flow: 'heavy', space, at: '1' });
  assert.equal(isSeparate(list, folder, space), false, 'already kept here');
  assert.equal(isSeparate(list, join(tmpdir(), 'other'), space), true, 'a different project in the same space');
  const [again, ...rest] = record(list, { folder, flow: 'efficient', space: null, at: '2' });
  assert.deepEqual([again, rest], [{ folder, flow: 'efficient', space, at: '1' }, []], 'resumed from the app, it stays in its space');
});

test('the greeting shows the pug and records the project', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'hello-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = join(home, 'shop');
  mkdirSync(project);
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, HC_TERMINAL_ID: '' } });
  const out = run(project, 'heavy');
  assert.equal(out.status, 0, out.stderr);
  assert.ok(out.stdout.startsWith(PUG) && out.stdout.includes('Cletus is on it: shop (Heavy)'));
  assert.match(PUG, /^[\x20-\x7e\n]+$/, 'plain characters only');
  const [saved] = JSON.parse(readFileSync(join(home, '.cache', 'herdr-orchestration', 'cletus-projects.json'), 'utf8'));
  assert.deepEqual([saved.folder, saved.flow, saved.space], [realpathSync.native(project), 'heavy', null]);
  for (const bad of [[], ['shop', 'heavy'], [project, 'other'], [join(home, 'missing'), 'heavy'], [project, 'heavy', '--go']]) assert.equal(run(...bad).status, 2);
});
