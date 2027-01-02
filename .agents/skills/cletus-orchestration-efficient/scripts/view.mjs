// A local web page for watching and steering Efficient runs. The page itself uses no tokens.
// A run opens it automatically. By hand: node view.mjs [project folder ...] [--port 4717] | node view.mjs --demo
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { started } from './hello.mjs';
import { addRequest, listRequests, removeRequest } from './requests.mjs';
import { program } from './usage.mjs';

const APP = 'autopilot-view';
const PORT = 4717;
const ACTIVE = ['running', 'waiting'];
const MAX = 5_000_000;
const lastGood = new Map(); // shown if a file is caught mid-write

function tail(file, bytes = 60_000) {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size;
    const buffer = Buffer.alloc(Math.min(size, bytes));
    readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    const lines = buffer.toString('utf8').split('\n');
    if (size > bytes) lines.shift(); // probably cut in half
    return lines.flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).slice(-60);
  } finally { closeSync(fd); }
}
const plainFile = (f) => { try { const s = lstatSync(f); return s.isFile() && s.size < MAX; } catch { return false; } };

const active = (r) => Number(ACTIVE.includes(r.status.state) && !r.interrupted);

export function readRuns(projects, now = Date.now()) {
  return projects.flatMap((project) => {
    const home = join(project, '.orchestration', 'autopilot');
    let folders = [];
    try { folders = readdirSync(home, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch { /* no runs yet */ }
    let lock;
    try { const f = join(home, 'run.lock'); lock = { pid: Number(readFileSync(f, 'utf8')), at: lstatSync(f).mtimeMs }; } catch { /* nothing running */ }
    return folders.flatMap(({ name }) => {
      const file = join(home, name, 'status.json');
      const log = join(home, name, 'log.jsonl');
      const id = `${project}|${name}`;
      if (!plainFile(file)) { if (!lastGood.has(id)) return []; } else {
        try {
          const status = JSON.parse(readFileSync(file, 'utf8'));
          if (status.version === 1 && Array.isArray(status.tasks)) lastGood.set(id, status);
        } catch { /* keep the last good copy */ }
      }
      const status = lastGood.get(id);
      if (!status) return [];
      let events = [];
      try { if (lstatSync(log).isFile()) events = tail(log); } catch { /* no log yet */ }
      // The run touches its lock every minute, so an old or missing lock means it died or the computer slept.
      const alive = Boolean(lock && lock.pid === status.pid && now - lock.at < 5 * 60_000);
      return [{ id, folder: project, project: basename(project), status, events, requests: listRequests(join(home, name)).map(({ action, task }) => ({ action, task })), interrupted: ACTIVE.includes(status.state) && !alive }];
    });
  // Active runs first, then the newest.
  }).sort((a, b) => active(b) - active(a) || String(b.status.updatedAt).localeCompare(String(a.status.updatedAt)));
}

export function demoRuns(now = Date.now()) {
  const ago = (min) => new Date(now - min * 60_000).toISOString();
  const tokens = (b, r) => ({ builder: { input: b, cached: Math.round(b * 0.9), output: 1900 }, reviewer: { input: r, cached: Math.round(r * 0.5), output: 3100 } });
  return [{
    id: 'demo', project: 'Sample project', interrupted: false, requests: [], startable: true,
    status: {
      version: 1, name: 'recipe-search', branch: 'autopilot/recipe-search', state: 'running', reason: null, waitingUntil: null, updatedAt: ago(0),
      platforms: {
        codex: { pauseAt: 80, checkedAt: ago(1), windows: [{ name: 'five_hour', used: 46, resetsAt: now + 7_900_000 }, { name: 'seven_day', used: 21, resetsAt: now + 4 * 86_400_000 }] },
        claude: { pauseAt: 80, checkedAt: ago(4), windows: [{ name: 'five_hour', used: 83, resetsAt: now + 2_400_000 }, { name: 'seven_day', used: 34, resetsAt: now + 2 * 86_400_000 }] },
      },
      tasks: [
        { id: 'index', title: 'Index recipes by ingredient', risk: 'normal', status: 'passed', builder: 'codex', reviewer: 'claude', models: { builder: 'gpt-6.3-astra', reviewer: 'claude-opus-5-6' }, testFixes: 0, reviewFixes: 1, blockersFound: 1, proof: 'yes', sha: 'b6ba25f0000', startedAt: ago(38), endedAt: ago(29), tokens: tokens(212_000, 104_000), notes: 'The empty-search problem is resolved.\n\nMinor: the index could share its tokenizer with the import screen.' },
        { id: 'import', title: 'Import recipes from a file', risk: 'high', status: 'parked', kind: 'decision', reason: 'BLOCKED: Should an imported recipe replace one with the same name, or be saved as a copy?', builder: 'codex', testFixes: 0, reviewFixes: 0, startedAt: ago(29), endedAt: ago(27), tokens: { builder: { input: 41_000, cached: 30_000, output: 400 } } },
        { id: 'search', title: 'Search by ingredient', risk: 'high', status: 'running', step: 'fixing', doing: 'Editing search.ts', stepSince: ago(2), builder: 'codex', models: { tester: 'claude-opus-5-6', builder: 'gpt-6.3-astra' }, testFixes: 1, reviewFixes: 0, startedAt: ago(9), tokens: { builder: { input: 178_000, cached: 160_000, output: 2400 } } },
        { id: 'empty', title: 'Explain an empty result', risk: 'low', after: ['search'], status: 'pending' },
        { id: 'undo', title: 'Undo an import', risk: 'normal', after: ['import'], status: 'blocked' },
      ],
    },
    events: [
      { at: ago(29), event: 'passed', task: 'index', detail: 'b6ba25f' }, { at: ago(27), event: 'parked', task: 'import', detail: 'Needs a decision' },
      { at: ago(9), event: 'building', task: 'search', detail: 'codex' }, { at: ago(5), event: 'tests failed', task: 'search', detail: 'npm test (exit 1)' },
      { at: ago(4), event: 'fixing', task: 'search', detail: 'codex' },
    ],
  }];
}

// ---- which projects to show ----
// One page shows every project that has used it, so only one viewer is needed.
const listFile = () => join(homedir(), '.cache', 'herdr-orchestration', 'autopilot-projects.json');
export function knownProjects() {
  try { return JSON.parse(readFileSync(listFile(), 'utf8')).filter((p) => typeof p === 'string'); } catch { return []; }
}
export function remember(folders) {
  const old = knownProjects();
  const list = [...new Set([...folders.map((f) => resolve(f)), ...old])].slice(0, 20);
  if (JSON.stringify(list) === JSON.stringify(old)) return;
  mkdirSync(dirname(listFile()), { recursive: true });
  const temp = `${listFile()}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(list, null, 2) + '\n');
  renameSync(temp, listFile());
}

// ---- acting on a run ----
// Only queues that were started by hand or by an agent on this computer can be started again from the page.
// The path is kept in your home folder, so a project's own files cannot point the page at something else.
const queuesFile = () => join(homedir(), '.cache', 'herdr-orchestration', 'autopilot-queues.json');
const queueKey = (project, name) => `${resolve(project)}|${name}`;
function knownQueues() { try { return JSON.parse(readFileSync(queuesFile(), 'utf8')); } catch { return {}; } }
export function rememberQueue(project, { name, file }) {
  const all = knownQueues();
  const key = queueKey(project, name);
  if (all[key] === file) return;
  mkdirSync(dirname(queuesFile()), { recursive: true });
  const temp = `${queuesFile()}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify({ ...all, [key]: file }, null, 2) + '\n');
  renameSync(temp, queuesFile());
}
// How this run was started, so that the desktop app can start it again the same way.
function rememberRunner() {
  const file = join(homedir(), '.cache', 'herdr-orchestration', 'autopilot-runner.json');
  const text = JSON.stringify({ node: process.execPath, script: fileURLToPath(new URL('./run.mjs', import.meta.url)), path: process.env.PATH ?? process.env.Path ?? '' }, null, 2) + '\n';
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, text);
  renameSync(temp, file);
}
// This page may have been started from an agent's terminal. A run started here does not belong to that terminal or its space.
export function ownEnvironment(env = process.env) {
  const { HC_TERMINAL_ID, HC_TERMINAL_SOCKET, HC_SCOPE, ...rest } = env;
  return rest;
}
function startRun(file, output, done) {
  const fd = openSync(output, 'w');
  try {
    spawn(process.execPath, [fileURLToPath(new URL('./run.mjs', import.meta.url)), file], { cwd: homedir(), env: ownEnvironment(), detached: true, stdio: ['ignore', fd, fd], windowsHide: true })
      .on('error', () => done(-1)).on('exit', done).unref();
  } finally { closeSync(fd); }
}
class Refused extends Error {}
export function createControls(projects, { start = startRun } = {}) {
  const starting = new Map(); // project -> when the page started a run there
  const failed = new Map(); // run -> why it did not start
  const handed = new Set(); // runs given a retry while active
  const all = () => readRuns(projects());
  const dir = (run) => join(run.folder, '.orchestration', 'autopilot', run.status.name);
  const busy = (runs, project) => starting.has(project) || runs.some((r) => r.folder === project && active(r));
  function launch(run) {
    const file = knownQueues()[queueKey(run.folder, run.status.name)];
    if (!file || !existsSync(file)) throw new Refused('The queue file for this run could not be found. Start it from your agent instead.');
    const before = run.status.updatedAt;
    const output = join(dir(run), 'page-start.txt');
    failed.delete(run.id);
    starting.set(run.folder, run.id);
    start(file, output, (code) => {
      starting.delete(run.folder);
      const after = all().find((r) => r.id === run.id);
      if (code && after?.status.updatedAt === before) failed.set(run.id, tailText(output) || 'The run could not be started.');
    });
  }
  return {
    read: () => { const queues = knownQueues(); return all().map(({ folder, ...r }) => ({ ...r, starting: starting.get(folder) === r.id && !active(r), startable: Boolean(queues[queueKey(folder, r.status.name)]), problem: failed.get(r.id) })); },
    act({ id, action, task, answer }) {
      const runs = all();
      const run = runs.find((r) => r.id === id);
      if (!run) throw new Refused('That run no longer exists.');
      const t = run.status.tasks.find((x) => x.id === task);
      const on = active(run) || starting.get(run.folder) === id; // a run that is starting reads its requests soon
      if (action === 'pause' || action === 'stop') {
        if (!on) throw new Refused('This run is not active.');
        return void addRequest(dir(run), { action });
      }
      if (action === 'skip') {
        if (t?.status !== 'pending') throw new Refused('Only a task that has not started can be skipped.');
        return void addRequest(dir(run), { action, task });
      }
      if (action === 'retry') {
        if (!['parked', 'skipped'].includes(t?.status)) throw new Refused('This task is not waiting for you.');
        if (answer !== undefined && (typeof answer !== 'string' || answer.length > 4000)) throw new Refused('Keep the answer under 4,000 characters.');
        if (run.requests.some((r) => r.action === 'retry' && r.task === task)) throw new Refused('This task is already set to try again.');
      } else if (action !== 'resume') throw new Refused('Unknown action.');
      if (!on && busy(runs, run.folder)) throw new Refused('Another run is active in this project. Try again when it finishes.');
      if (action === 'resume' && on) throw new Refused('This run is already active.');
      const file = action === 'retry' && addRequest(dir(run), { action, task, answer });
      if (on) return void handed.add(id);
      try { launch(run); } catch (e) { if (file) removeRequest({ file }); throw e; }
    },
    // A run can finish just as an answer is sent. Start it again so that the answer is used.
    followUp() {
      if (!handed.size) return;
      const runs = all();
      for (const id of handed) {
        const run = runs.find((r) => r.id === id);
        if (run && active(run) && run.requests.some((r) => r.action === 'retry')) continue;
        if (run && busy(runs, run.folder) && !active(run)) continue;
        handed.delete(id);
        if (run?.status.state === 'finished' && run.requests.some((r) => r.action === 'retry')) try { launch(run); } catch (e) { failed.set(id, e.message); }
      }
    },
  };
}
const tailText = (f) => { try { return readFileSync(f, 'utf8').trim().slice(-600); } catch { return ''; } };

// Anyone on this computer, including test code in a sandbox, can load the page. Only a tab opened by the viewer
// itself gets a one-time code, which it swaps for the key that the buttons need. Neither is written to a file.
export function createView({ read, act }, { app = APP, open = () => {}, projects = started } = {}) {
  const page = readFileSync(new URL('./view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const hash = (tag) => `'sha256-${createHash('sha256').update(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(page)[1]).digest('base64')}'`;
  const headers = {
    'Content-Security-Policy': `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store',
  };
  const key = randomBytes(32).toString('hex');
  const codes = new Set();
  let seen = -Infinity, opened = -Infinity;
  const body = (req) => new Promise((done, fail) => {
    let text = '';
    req.setEncoding('utf8').on('data', (d) => { text += d; if (text.length > 20_000) { fail(new Refused('Too long.')); req.destroy(); } }).on('error', fail)
      .on('end', () => { try { const j = JSON.parse(text || '{}'); done(j && typeof j === 'object' ? j : {}); } catch { fail(new Refused('Unreadable request.')); } });
  });
  const server = createServer(async (req, res) => {
    const send = (code, type, text) => { res.writeHead(code, { ...headers, 'Content-Type': `${type}; charset=utf-8` }); res.end(text); };
    const json = (value, code = 200) => send(code, 'application/json', JSON.stringify(value));
    // Checking the host stops another website from reaching this page through a changed DNS name.
    const { port } = server.address();
    const { host, origin } = req.headers;
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host)) return send(403, 'text/plain', 'Not allowed');
    try {
      if (req.method === 'POST') {
        const own = origin === `http://${host}`;
        if (req.url === '/open' && (own || !origin)) {
          // Safe for anyone to ask: the code goes only to your browser.
          if (Date.now() - opened > 3000) { opened = Date.now(); open(server.link()); }
          return json({ ok: true });
        }
        if (!own || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return send(403, 'text/plain', 'Not allowed');
        if (req.url === '/session') return codes.delete((await body(req)).code) ? json({ key }) : json({ error: 'This link was already used.' }, 401);
        if (req.url !== '/act') return send(404, 'text/plain', 'Not found');
        if (req.headers['x-autopilot-key'] !== key) return json({ error: 'This tab can only view.' }, 401);
        act(await body(req));
        return json({ ok: true });
      }
      if (req.method !== 'GET') return send(405, 'text/plain', 'Not allowed');
      if (req.url === '/') return send(200, 'text/html', page);
      if (req.url === '/health') return json({ app, watched: server.watched() });
      if (req.url !== '/data') return send(404, 'text/plain', 'Not found');
      seen = Date.now();
      json({ runs: read(), projects: projects() });
    } catch (e) { if (!res.headersSent) e instanceof Refused ? json({ error: e.message }, 409) : json({ error: 'Something went wrong in the viewer.' }, 500); }
  });
  // Whether a browser tab has the page open. A tab in the background asks about once a minute.
  server.watched = () => Date.now() - seen < 150_000;
  server.link = () => {
    const code = randomBytes(24).toString('hex');
    codes.add(code);
    if (codes.size > 20) codes.delete(codes.values().next().value);
    return `${address(server.address().port)}/#${code}`;
  };
  return server;
}

// ---- opening it automatically ----
const address = (port) => `http://127.0.0.1:${port}`;
async function health(port) {
  try {
    const h = await (await fetch(`${address(port)}/health`, { signal: AbortSignal.timeout(1500) })).json();
    return h.app === APP ? h : null;
  } catch { return null; }
}
function openBrowser(url) {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return;
  const [cmd, ...args] = process.platform === 'win32' ? [join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? '/usr/bin/open' : program('xdg-open')];
  spawn(cmd, [...args, url], { cwd: homedir(), detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}
// Asks the viewer to open a tab, because only the viewer can give a tab its key.
const askToOpen = (port) => fetch(`${address(port)}/open`, { method: 'POST', signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);

// The desktop app writes this file when it has been opened, and refreshes it while it is running.
function showApp() {
  const file = join(homedir(), '.cache', 'herdr-orchestration', 'autopilot-app.json');
  try {
    const { exe } = JSON.parse(readFileSync(file, 'utf8'));
    if (!isAbsolute(exe) || !lstatSync(exe).isFile()) return false;
    if (Date.now() - lstatSync(file).mtimeMs > 90_000) spawn(exe, [], { cwd: homedir(), detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
    return true;
  } catch { return false; } // not installed
}

// Starts the viewer unless it is already running, and opens a tab unless one is already open. Uses the desktop app instead if it is installed.
// Returns where to look, or null.
export async function showView(project, { port = PORT, queue } = {}) {
  remember([project]);
  if (queue) { rememberQueue(project, queue); rememberRunner(); }
  if (showApp()) return 'the Cletus Orchestration app';
  let h = await health(port);
  if (!h) {
    // Started from the home folder so that it does not hold the project folder open.
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--background', '--port', String(port)], { cwd: homedir(), detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
    for (let i = 0; i < 25 && !h; i++) { await new Promise((r) => setTimeout(r, 200)); h = await health(port); }
  }
  if (!h) return null;
  if (!h.watched) await askToOpen(port);
  return address(port);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--port');
  const port = at < 0 ? PORT : Number(args.splice(at, 2)[1]);
  const demo = args.includes('--demo');
  const background = args.includes('--background');
  const folders = args.filter((a) => !['--demo', '--background'].includes(a));
  if (folders.some((f) => f.startsWith('-')) || !Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('Usage: node view.mjs [project folder ...] [--port 4717] | node view.mjs --demo');
    process.exitCode = 2;
  } else {
    if (!demo && folders.length) remember(folders);
    else if (!demo && !background && existsSync(join('.orchestration', 'autopilot'))) remember(['.']);
    const controls = demo ? { read: () => demoRuns(), act() { throw new Refused('This is only a sample, so its buttons do nothing.'); } } : createControls(knownProjects);
    const server = createView(controls, { app: demo ? 'autopilot-demo' : APP, ...(demo && { projects: () => [] }), open: openBrowser });
    server.on('error', async (e) => {
      if (e.code === 'EADDRINUSE' && !demo && await health(port)) { await askToOpen(port); return console.log(`The progress page is already running: ${address(port)}`); }
      console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Choose another with --port.` : e.message);
      process.exitCode = 2;
    });
    server.listen(port, '127.0.0.1', () => {
      if (!background) openBrowser(server.link());
      console.log(`Progress page: ${address(server.address().port)}  (Ctrl+C to close; this does not stop a run)`);
    });
    if (!demo) setInterval(() => controls.followUp(), 3000).unref();
    if (background) {
      // Closes itself after 12 hours with no open tab and no active run. Counted in minutes awake, so sleep does not use them up.
      let idle = 0;
      setInterval(() => { idle = server.watched() || readRuns(knownProjects()).some(active) ? 0 : idle + 1; if (idle >= 720) process.exit(); }, 60_000);
    }
  }
}
