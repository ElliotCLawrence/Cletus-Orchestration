import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { listRequests } from '../.agents/skills/cletus-orchestration-efficient/scripts/requests.mjs';
import { createControls, createView, demoRuns, ownEnvironment, readRuns, rememberQueue, showView } from '../.agents/skills/cletus-orchestration-efficient/scripts/view.mjs';

const script = fileURLToPath(new URL('../.agents/skills/cletus-orchestration-efficient/scripts/view.mjs', import.meta.url));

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
function ownHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'autopilot-home-'));
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  t.after(() => { for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : process.env[k] = v; rmSync(home, { recursive: true, force: true }); });
  return home;
}
const get = (server, path, options = {}) => new Promise((done, fail) => {
  const r = request({ host: '127.0.0.1', port: server.address().port, path, ...options }, (res) => {
    let body = '';
    res.setEncoding('utf8').on('data', (d) => { body += d; }).on('end', () => done({ code: res.statusCode, headers: res.headers, body }));
  });
  r.on('error', fail).end(options.body);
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

test('the page is local and refuses other hosts', async (t) => {
  const server = createView({ read: () => demoRuns() });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const page = await get(server, '/');
  assert.equal(page.code, 200);
  assert.match(page.headers['content-security-policy'], /default-src 'none'; script-src 'sha256-/);
  assert.doesNotMatch(page.body, /innerHTML|https?:\/\/(?!www\.w3\.org)/);
  assert.equal(JSON.parse((await get(server, '/data')).body).runs[0].status.tasks.length, 5);
  assert.equal((await get(server, '/data', { headers: { host: 'example.com' } })).code, 403);
  assert.equal((await get(server, '/data', { method: 'PUT' })).code, 405);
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
  const home = ownHome(t);
  const opened = [];
  const server = createView(createControls(() => JSON.parse(readFileSync(join(home, '.cache', 'herdr-orchestration', 'autopilot-projects.json'), 'utf8'))), { open: (u) => opened.push(u) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const port = server.address().port, url = `http://127.0.0.1:${port}`;
  const show = (p) => showView(p.root, { port });
  assert.equal(await show(a), url);
  assert.equal(opened.length, 1);
  assert.match(opened[0], new RegExp(`^${url}/#[0-9a-f]{48}$`));
  assert.equal((await (await fetch(url + '/data')).json()).runs.length, 1);
  await show(b);
  assert.equal(opened.length, 1, 'the open tab is reused');
  assert.equal((await (await fetch(url + '/data')).json()).runs.length, 2, 'a running viewer picks up a new project');
  await show(a);
  assert.deepEqual(JSON.parse(readFileSync(join(home, '.cache', 'herdr-orchestration', 'autopilot-projects.json'), 'utf8')), [a.root, b.root]);
});

test('active runs come first', (t) => {
  const old = project(t), done = project(t, { state: 'finished' });
  writeFileSync(old.lock, '42');
  writeFileSync(join(done.run, 'status.json'), JSON.stringify({ ...done.status, updatedAt: '2027-01-01T00:00:00Z' }));
  assert.deepEqual(readRuns([done.root, old.root]).map((r) => r.status.state), ['running', 'finished']);
});

test('only a tab the viewer opened can press buttons', async (t) => {
  const done = [], opened = [];
  const server = createView({ read: () => [], act: (x) => done.push(x) }, { open: (u) => opened.push(u) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const send = (path, body, headers = {}) => get(server, path, { method: 'POST', body: JSON.stringify(body), headers: { origin, 'content-type': 'application/json', ...headers } });
  const request = { id: 'x', action: 'stop' };

  assert.equal((await send('/act', request)).code, 401, 'no key');
  assert.equal((await send('/open', {}, { origin: 'http://example.com' })).code, 403);
  const asked = await get(server, '/open', { method: 'POST' });
  assert.equal(asked.code, 200);
  assert.doesNotMatch(asked.body, /[0-9a-f]{20}/, 'the code goes only to the browser');
  assert.doesNotMatch((await get(server, '/')).body + (await get(server, '/data')).body + (await get(server, '/health')).body, /[0-9a-f]{48}/);
  await send('/open', {});
  assert.equal(opened.length, 1, 'cannot be used to open many tabs');

  const code = opened[0].split('#')[1];
  assert.equal((await send('/session', { code: 'wrong' })).code, 401);
  assert.equal((await send('/session', { code }, { origin: 'http://example.com' })).code, 403);
  const { key } = JSON.parse((await send('/session', { code })).body);
  assert.equal((await send('/session', { code })).code, 401, 'a code works once');
  assert.equal((await send('/act', request, { 'x-autopilot-key': key, origin: 'http://example.com' })).code, 403);
  assert.equal((await send('/act', request, { 'x-autopilot-key': key, 'content-type': 'text/plain' })).code, 403);
  assert.deepEqual(done, []);
  assert.equal((await send('/act', request, { 'x-autopilot-key': key })).code, 200);
  assert.deepEqual(done, [request]);
});

test('a run started from the page does not belong to the terminal that opened the page', () => {
  assert.deepEqual(ownEnvironment({ PATH: 'p', HC_TERMINAL_ID: 't1', HC_TERMINAL_SOCKET: 's', HC_SCOPE: 'x' }), { PATH: 'p' });
});

test('buttons only do what fits the state of the run', (t) => {
  ownHome(t);
  const p = project(t, { state: 'paused' });
  const save = (state, ...tasks) => writeFileSync(join(p.run, 'status.json'), JSON.stringify({ ...p.status, state, tasks }));
  const task = (id, status) => ({ id, title: id, status });
  const started = [];
  const c = createControls(() => [p.root], { start: (file, output, done) => started.push({ file, output, done }) });
  const id = () => c.read()[0].id;
  const act = (action, more) => c.act({ id: id(), action, ...more });
  const requests = () => listRequests(p.run).map(({ action, task: x, answer }) => ({ action, task: x, answer }));

  save('paused', task('one', 'parked'), task('two', 'pending'), task('three', 'parked'));
  assert.throws(() => act('pause'), /not active/);
  assert.throws(() => act('resume'), /could not be found/, 'a project cannot name its own queue');
  assert.throws(() => act('retry', { task: 'one' }), /could not be found/);
  assert.deepEqual(requests(), [], 'a retry that cannot start leaves nothing behind');
  assert.throws(() => act('retry', { task: 'two' }), /not waiting/);
  assert.throws(() => act('retry', { task: 'one', answer: 'x'.repeat(4001) }), /4,000/);
  assert.throws(() => act('format-disk'), /Unknown/);

  const queue = join(p.root, 'queue.json');
  writeFileSync(queue, '{}');
  rememberQueue(p.root, { name: 'demo', file: queue });
  act('retry', { task: 'one', answer: 'Blue' });
  assert.deepEqual(requests(), [{ action: 'retry', task: 'one', answer: 'Blue' }]);
  assert.equal(started[0].file, queue);
  assert.equal(c.read()[0].starting, true);
  assert.throws(() => act('resume'), /already active/, 'a double click starts one run');
  act('retry', { task: 'three' });
  assert.equal(requests().length, 2, 'an answer is accepted while the run starts');
  assert.equal(started.length, 1);
  writeFileSync(started[0].output, 'It broke');
  started[0].done(2);
  assert.equal(c.read()[0].problem, 'It broke');

  // While active, a request waits for the run. If the run ends first, it is started again.
  rmSync(join(p.run, 'requests'), { recursive: true });
  writeFileSync(p.lock, '42');
  save('running', task('one', 'parked'), task('two', 'pending'));
  act('retry', { task: 'one', answer: 'Red' });
  assert.throws(() => act('retry', { task: 'one' }), /already set/);
  act('skip', { task: 'two' });
  c.followUp();
  assert.equal(started.length, 1);
  save('finished', task('one', 'parked'));
  rmSync(p.lock);
  c.followUp();
  assert.equal(started.length, 2);
});

test('the desktop app is used instead of a browser tab when it is installed', async (t) => {
  const p = project(t), home = ownHome(t), cache = join(home, '.cache', 'herdr-orchestration');
  mkdirSync(cache, { recursive: true });
  const app = join(cache, 'autopilot-app.json');
  writeFileSync(app, JSON.stringify({ exe: process.execPath }));
  // Port 9 has no viewer, so an answer can only mean that the app was found. The file is fresh, so nothing is started.
  assert.equal(await showView(p.root, { port: 9, queue: { name: 'demo', file: join(p.root, 'queue.json') } }), 'the Cletus Orchestration app');
  const runner = JSON.parse(readFileSync(join(cache, 'autopilot-runner.json'), 'utf8'));
  assert.equal(runner.node, process.execPath);
  assert.match(runner.script, /run\.mjs$/);

  const opened = [];
  const server = createView({ read: () => [] }, { open: (u) => opened.push(u) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  writeFileSync(app, JSON.stringify({ exe: join(home, 'removed.exe') }));
  assert.match(await showView(p.root, { port: server.address().port }), /^http/, 'an app that was removed is ignored');
  assert.equal(opened.length, 1);
});

test('recent activity is told in short sentences', () => {
  const page = readFileSync(new URL('../.agents/skills/cletus-orchestration-efficient/scripts/view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const story = new Function(`${/^function story\([\s\S]*?^}/m.exec(page)[0]}; return story;`)();
  let active = true;
  const tell = (...events) => story(events.map(([event, detail, task = 'a']) => ({ at: '2026-01-01T00:00:00Z', event, task, detail })), [{ id: 'a', title: 'Search' }], active).map((l) => l.text + (l.count > 1 ? ` x${l.count}` : ''));
  assert.deepEqual(tell(['building', 'codex'], ['testing'], ['tests failed', '$ npm test (exit 1)'], ['fixing', 'codex'], ['testing'], ['tests failed', '$ npm run check (exit 2)'], ['fixing', 'codex'],
    ['testing'], ['reviewing', 'claude'], ['reviewed', 'changes, 1 blockers'], ['fixing', 'codex'], ['testing'], ['reviewing', 'claude'], ['reviewed', 'pass, 0 blockers'], ['passed', '1a33142']),
  ['Tests failed on “Search” x2', 'The review of “Search” found 1 problem to fix', 'Finished “Search”']);
  assert.deepEqual(tell(['passed', 'abc'], ['building', 'codex']), ['Finished “Search”', 'Building “Search” now'], 'the latest step is shown');
  assert.deepEqual(tell(['something new', 'x']), ['Search: something new (x)'], 'unknown events are not hidden');
  assert.deepEqual(tell(['reviewed', 'pass, 2 blockers'], ['parked', 'x']), ['The review of “Search” found 2 problems to fix', '“Search” needs you: x'], 'a pass with blockers is not a pass');
  active = false;
  assert.deepEqual(tell(['building', 'codex']), ['Started building “Search”'], 'a run that died is not building now');
});
