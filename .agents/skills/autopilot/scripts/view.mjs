// A read-only web page showing autopilot runs. Uses no tokens and changes nothing.
// Usage: node view.mjs [project folder ...] [--port 4717] | node view.mjs --demo
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
      return [{ id, project: basename(project), status, events, interrupted: ACTIVE.includes(status.state) && !alive }];
    });
  }).sort((a, b) => String(b.status.updatedAt).localeCompare(String(a.status.updatedAt)));
}

export function demoRuns(now = Date.now()) {
  const ago = (min) => new Date(now - min * 60_000).toISOString();
  const tokens = (b, r) => ({ builder: { input: b, cached: Math.round(b * 0.9), output: 1900 }, reviewer: { input: r, cached: Math.round(r * 0.5), output: 3100 } });
  return [{
    id: 'demo', project: 'Sample project', interrupted: false,
    status: {
      version: 1, name: 'recipe-search', branch: 'autopilot/recipe-search', state: 'running', reason: null, waitingUntil: null, updatedAt: ago(0),
      platforms: {
        codex: { pauseAt: 80, checkedAt: ago(1), windows: [{ name: 'five_hour', used: 46, resetsAt: now + 7_900_000 }, { name: 'seven_day', used: 21, resetsAt: now + 4 * 86_400_000 }] },
        claude: { pauseAt: 80, checkedAt: ago(4), windows: [{ name: 'five_hour', used: 83, resetsAt: now + 2_400_000 }, { name: 'seven_day', used: 34, resetsAt: now + 2 * 86_400_000 }] },
      },
      tasks: [
        { id: 'index', title: 'Index recipes by ingredient', risk: 'normal', status: 'passed', builder: 'codex', reviewer: 'claude', testFixes: 0, reviewFixes: 1, blockersFound: 1, proof: 'yes', sha: 'b6ba25f0000', startedAt: ago(38), endedAt: ago(29), tokens: tokens(212_000, 104_000), notes: 'The empty-search problem is resolved.\n\nMinor: the index could share its tokenizer with the import screen.' },
        { id: 'import', title: 'Import recipes from a file', risk: 'high', status: 'parked', kind: 'decision', reason: 'BLOCKED: Should an imported recipe replace one with the same name, or be saved as a copy?', builder: 'codex', testFixes: 0, reviewFixes: 0, startedAt: ago(29), endedAt: ago(27), tokens: { builder: { input: 41_000, cached: 30_000, output: 400 } } },
        { id: 'search', title: 'Search by ingredient', risk: 'normal', status: 'running', step: 'testing', stepSince: ago(2), builder: 'codex', testFixes: 1, reviewFixes: 0, startedAt: ago(9), tokens: { builder: { input: 178_000, cached: 160_000, output: 2400 } } },
        { id: 'empty', title: 'Explain an empty result', risk: 'low', after: ['search'], status: 'pending' },
        { id: 'undo', title: 'Undo an import', risk: 'normal', after: ['import'], status: 'blocked' },
      ],
    },
    events: [
      { at: ago(29), event: 'passed', task: 'index', detail: 'b6ba25f' }, { at: ago(27), event: 'parked', task: 'import', detail: 'Needs a decision' },
      { at: ago(9), event: 'building', task: 'search', detail: 'codex' }, { at: ago(5), event: 'tests failed', task: 'search', detail: 'npm test (exit 1)' },
      { at: ago(4), event: 'fixing', task: 'search', detail: 'codex' }, { at: ago(2), event: 'testing', task: 'search' },
    ],
  }];
}

export function createView(read) {
  const page = readFileSync(new URL('./view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const hash = (tag) => `'sha256-${createHash('sha256').update(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(page)[1]).digest('base64')}'`;
  const headers = {
    'Content-Security-Policy': `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store',
  };
  const server = createServer((req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { ...headers, 'Content-Type': `${type}; charset=utf-8` }); res.end(body); };
    // Checking the host stops another website from reaching this page through a changed DNS name.
    const { port } = server.address();
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(403, 'text/plain', 'Not allowed');
    if (req.method !== 'GET') return send(405, 'text/plain', 'Read only');
    if (req.url === '/') return send(200, 'text/html', page);
    if (req.url !== '/data') return send(404, 'text/plain', 'Not found');
    try { send(200, 'application/json', JSON.stringify({ runs: read() })); } catch { send(500, 'text/plain', 'Could not read the runs'); }
  });
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--port');
  const port = at < 0 ? 4717 : Number(args.splice(at, 2)[1]);
  const demo = args.includes('--demo');
  const folders = args.filter((a) => a !== '--demo');
  if (folders.some((f) => f.startsWith('-')) || !Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('Usage: node view.mjs [project folder ...] [--port 4717] | node view.mjs --demo');
    process.exitCode = 2;
  } else {
    const projects = [...new Set((folders.length ? folders : ['.']).map((f) => resolve(f)))];
    const server = createView(demo ? () => demoRuns() : () => readRuns(projects));
    server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. The page may already be open there, or choose another with --port.` : e.message); process.exitCode = 2; });
    server.listen(port, '127.0.0.1', () => console.log(`Autopilot view: http://127.0.0.1:${server.address().port}  (Ctrl+C to close; this does not stop a run)`));
  }
}
