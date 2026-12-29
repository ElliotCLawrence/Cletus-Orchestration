import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createView, demoRuns, readRuns, showView } from '../.agents/skills/autopilot/scripts/view.mjs';

const script = fileURLToPath(new URL('../.agents/skills/autopilot/scripts/view.mjs', import.meta.url));

function project(t, { state = 'running', pid = 42 } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'autopilot-view-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, '.orchestration', 'autopilot');
  const run = join(home, 'demo');
  mkdirSync(run, { recursive: true });
  const status = { version: 1, name: 'demo', state, pid, updatedAt: '2026-01-01T00:00:00Z', platforms: {}, tasks: [] };
  writeFileSync(join(run, 'status.json'), JSON.stringify(status));
  return { root, home, run, lock: join(home, 'run.lock'), status };
}
const get = (server, path, options = {}) => new Promise((done, fail) => {
  const r = request({ host: '127.0.0.1', port: server.address().port, path, ...options }, (res) => {
    let body = '';
    res.setEncoding('utf8').on('data', (d) => { body += d; }).on('end', () => done({ code: res.statusCode, headers: res.headers, body }));
  });
  r.on('error', fail).end();
});

test('a run is active only while its own lock is fresh', (t) => {
  const p = project(t);
  const interrupted = () => readRuns([p.root])[0].interrupted;
  assert.equal(interrupted(), true, 'no lock');
  writeFileSync(p.lock, '42');
  assert.equal(interrupted(), false);
  writeFileSync(p.lock, '43');
  assert.equal(interrupted(), true, 'another run holds the lock');
  writeFileSync(p.lock, '42');
  const old = new Date(Date.now() - 10 * 60_000);
  utimesSync(p.lock, old, old);
  assert.equal(interrupted(), true, 'old lock');
  const done = project(t, { state: 'finished' });
  assert.equal(readRuns([done.root])[0].interrupted, false);
});

test('half-written files keep the last good view and reading changes nothing', (t) => {
  const p = project(t);
  writeFileSync(join(p.run, 'log.jsonl'), '{"event":"building"}\n{"event":"test');
  mkdirSync(join(p.home, 'no.hooks'));
  const files = readdirSync(p.home, { recursive: true });
  const [first, ...rest] = readRuns([p.root]);
  assert.equal(rest.length, 0);
  assert.deepEqual(first.events, [{ event: 'building' }]);
  assert.deepEqual(readdirSync(p.home, { recursive: true }), files);
  writeFileSync(join(p.run, 'status.json'), '{"version":');
  assert.equal(readRuns([p.root])[0].status.name, 'demo');
  assert.deepEqual(readRuns([join(p.root, 'missing')]), []);
});

test('the page is read-only, local and refuses other hosts', async (t) => {
  const server = createView(() => demoRuns());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const page = await get(server, '/');
  assert.equal(page.code, 200);
  assert.match(page.headers['content-security-policy'], /default-src 'none'; script-src 'sha256-/);
  assert.doesNotMatch(page.body, /innerHTML|https?:\/\/(?!www\.w3\.org)/);
  assert.equal(JSON.parse((await get(server, '/data')).body).runs[0].status.tasks.length, 5);
  assert.equal((await get(server, '/data', { headers: { host: 'example.com' } })).code, 403);
  assert.equal((await get(server, '/data', { method: 'POST' })).code, 405);
  assert.equal((await get(server, '/../view.mjs')).code, 404);
});

test('wrong arguments explain the usage', () => {
  for (const args of [['--nope'], ['--port', 'x'], ['--port']]) {
    const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 10_000 });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Usage/);
  }
});

test('one viewer serves every project and a tab opens only when none is open', async (t) => {
  const a = project(t), b = project(t);
  const home = mkdtempSync(join(tmpdir(), 'autopilot-home-'));
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  t.after(() => { for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : process.env[k] = v; rmSync(home, { recursive: true, force: true }); });
  const child = spawn(process.execPath, [script, '--background', '--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  const url = await new Promise((r) => child.stdout.setEncoding('utf8').on('data', (d) => { const m = /http:\S+/.exec(d); if (m) r(m[0]); }));
  const port = Number(new URL(url).port);
  const opened = [];
  const show = (p) => showView(p.root, { port, open: (u) => opened.push(u) });
  assert.equal(await show(a), url);
  assert.deepEqual(opened, [url]);
  assert.equal((await (await fetch(url + '/data')).json()).runs.length, 1);
  await show(b);
  assert.equal(opened.length, 1, 'the open tab is reused');
  assert.equal((await (await fetch(url + '/data')).json()).runs.length, 2, 'a running viewer picks up a new project');
  await show(a);
  assert.deepEqual(JSON.parse(readFileSync(join(home, '.cache', 'herdr-orchestration', 'autopilot-projects.json'), 'utf8')), [a.root, b.root]);
  const again = spawnSync(process.execPath, [script, '--port', String(port)], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(again.status, 0);
  assert.match(again.stdout, /already running/);
});

test('active runs come first', (t) => {
  const old = project(t), done = project(t, { state: 'finished' });
  writeFileSync(old.lock, '42');
  writeFileSync(join(done.run, 'status.json'), JSON.stringify({ ...done.status, updatedAt: '2027-01-01T00:00:00Z' }));
  assert.deepEqual(readRuns([done.root, old.root]).map((r) => r.status.state), ['running', 'finished']);
});
