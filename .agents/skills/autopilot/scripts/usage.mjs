// Reads how much of each subscription window is used. Prints no account data.
// Usage: node usage.mjs [codex claude agy]
import { spawn, spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const system32 = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
export const shell = process.platform === 'win32' ? [join(system32, 'cmd.exe'), '/d', '/s', '/c'] : ['/bin/sh', '-c'];

// Windows looks in the working folder first, where a builder could plant a git.exe. Always use the full path.
export function program(name) {
  for (const folder of (process.env.PATH ?? process.env.Path ?? '').split(delimiter).filter(isAbsolute)) {
    const file = join(folder, process.platform === 'win32' ? `${name}.exe` : name);
    try { if (statSync(file).isFile()) return file; } catch { /* keep looking */ }
  }
  throw Error(`${name} was not found on PATH`);
}

export function killTree(child) {
  if (process.platform === 'win32') spawnSync(join(system32, 'taskkill.exe'), ['/pid', String(child.pid), '/t', '/f']);
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }
}

// Every window is { name, used (percent), resetsAt (ms, or null) }.
export function codexWindows(result) {
  const windows = ['primary', 'secondary'].map((k) => result?.rateLimits?.[k]).filter(Boolean)
    .map((w) => ({ name: windowName(w.windowDurationMins), used: w.usedPercent, resetsAt: w.resetsAt ? w.resetsAt * 1000 : null }));
  if (result?.ordinaryUsageAllowed === false && !windows.some((w) => w.used >= 100)) windows.push({ name: 'account', used: 100, resetsAt: null });
  return checked(windows);
}

// Reads the rate_limit_event lines that `claude -p --output-format stream-json` prints.
export function claudeWindows(stream) {
  const info = events(stream).filter((e) => e.type === 'rate_limit_event').pop()?.rate_limit_info;
  if (!info) return null;
  const windows = Object.entries(info.unifiedWindows ?? {}).map(([name, w]) => ({
    name, used: w.status === 'rejected' ? 100 : Math.round(w.utilization * 100), resetsAt: w.resetsAt ? w.resetsAt * 1000 : null,
  }));
  if (info.status === 'rejected' && !windows.some((w) => w.used >= 100)) {
    windows.push({ name: info.rateLimitType ?? 'account', used: 100, resetsAt: info.resetsAt ? info.resetsAt * 1000 : null });
  }
  return checked(windows);
}

// `agy usage` prints tab-separated rows: group, limit, percent remaining, reset time.
export function agyWindows(text) {
  return checked(text.split('\n').map((l) => l.split('\t')).filter((c) => /^\s*\d+(\.\d+)?%/.test(c[2] ?? '')).map((c) => ({
    name: `${c[0]} ${c[1].replace(/ Limit Remaining/i, '')}`.trim(), used: 100 - parseFloat(c[2]), resetsAt: Date.parse(c[3] ?? '') || null,
  })));
}

const windowName = (minutes) => (minutes === 300 ? 'five_hour' : minutes === 10080 ? 'seven_day' : `${minutes}_minutes`);
const checked = (windows) => (windows.length && windows.every((w) => Number.isFinite(w.used)) ? windows : null);
export const events = (text) => text.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

function capture(cmd, args, { input = '', until, seconds = 60 } = {}) {
  return new Promise((done) => {
    let out = '';
    const child = spawn(cmd, args, { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'ignore'], detached: process.platform !== 'win32', windowsHide: true });
    const timer = setTimeout(() => killTree(child), seconds * 1000);
    const finish = () => { clearTimeout(timer); done(out); };
    child.on('error', finish);
    child.on('close', finish);
    child.stdin.on('error', () => {});
    child.stdout.on('data', (d) => { out += d; if (until?.(out, child)) killTree(child); });
    child.stdin.write(input);
    if (!until) child.stdin.end();
  });
}

const readers = {
  // Asks Codex's local app server. Uses no tokens.
  async codex([cmd, ...pre]) {
    let asked = false;
    const send = (child, message) => child.stdin.write(JSON.stringify(message) + '\n');
    const answer = (out) => events(out).find((e) => e.id === 2);
    const out = await capture(cmd, [...pre, 'app-server'], {
      input: JSON.stringify({ id: 1, method: 'initialize', params: { clientInfo: { name: 'autopilot', version: '1' } } }) + '\n',
      until(text, child) {
        if (!asked && events(text).some((e) => e.id === 1)) {
          asked = true;
          send(child, { method: 'initialized' });
          send(child, { id: 2, method: 'account/rateLimits/read' });
        }
        return Boolean(answer(text));
      },
    });
    return codexWindows(answer(out)?.result);
  },
  // Claude reports usage only with a reply, so this sends one tiny request.
  async claude([cmd, ...pre]) {
    return claudeWindows(await capture(cmd, [...pre, '-p', '--restricted', '--tools', 'Read', '--permission-prompts', 'none', '--strict-mcp-config',
      '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--model', 'haiku'], { input: 'Reply with the word ok' }));
  },
  async agy([cmd, ...pre]) {
    return agyWindows(await capture(cmd, [...pre, 'usage']));
  },
};

// The model a platform uses when none is chosen, or undefined. Costs no tokens. Claude names its model in each reply instead.
export async function defaultModel(host, [cmd, ...pre]) {
  try {
    if (host === 'agy') return JSON.parse(await capture(cmd, [...pre, '-p=/model', '--output-format', 'json'])).command?.data?.id;
    if (host !== 'codex') return undefined;
    return await new Promise((done) => {
      const child = spawn(cmd, [...pre, 'app-server'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      const finish = (v) => { clearTimeout(timer); child.kill(); done(v); };
      const timer = setTimeout(finish, 10_000);
      child.on('error', () => finish());
      child.on('exit', () => finish());
      child.stdin.on('error', () => {});
      const send = (m) => child.stdin.write(JSON.stringify(m) + '\n');
      let text = '';
      child.stdout.setEncoding('utf8').on('data', (data) => {
        text += data;
        const lines = text.split('\n');
        text = lines.pop();
        for (const e of events(lines.join('\n'))) {
          if (e.id === 1) { send({ method: 'initialized' }); send({ id: 2, method: 'model/list', params: {} }); }
          if (e.id === 2) finish(e.result?.data?.find((m) => m.isDefault)?.id);
        }
      });
      send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'autopilot', version: '1' } } });
    });
  } catch { return undefined; }
}

// What a builder or reviewer is doing, from one line of its output. File names only, never commands or text.
export function activity(e) {
  const name = (p) => String(p ?? '').split(/[\\/]/).pop();
  const tool = (t, file) => (/^(Read|read_file|view_file)$/.test(t) ? `Reading ${name(file) || 'a file'}` : /^(Edit|Write)$/.test(t) ? `Editing ${name(file) || 'a file'}`
    : /^(Grep|Glob|grep_search|find_by_name|list_dir)$/.test(t) ? 'Searching the code' : t === 'StructuredOutput' ? 'Writing its verdict' : undefined);
  if (e.type === 'item.started' && e.item?.type === 'file_change') { const [first, ...more] = e.item.changes ?? []; return `Editing ${name(first?.path) || 'files'}${more.length ? ` and ${more.length} more` : ''}`; }
  if (e.type === 'item.started' && e.item?.type === 'command_execution') return 'Running a command';
  if (e.type === 'assistant') { const use = e.message?.content?.findLast?.((c) => c.type === 'tool_use'); return use && tool(use.name, use.input?.file_path); }
  if (e.event === 'step_update' && e.step_update?.state === 'ACTIVE') { const s = e.step_update; return s.tool_name && tool(s.tool_name, s.tool_info?.parameters?.Path ?? s.tool_info?.parameters?.AbsolutePath); }
  return undefined;
}

export async function readUsage(host, bin) {
  try { return await readers[host](bin ?? [program(host)]); } catch { return null; }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const hosts = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(readers);
  for (const [i, windows] of (await Promise.all(hosts.map((h) => readUsage(h)))).entries()) {
    if (!windows) console.log(`${hosts[i]}: unknown`);
    for (const w of windows ?? []) console.log(`${hosts[i]}: ${w.name} ${Math.round(w.used)}% used${w.resetsAt ? `, resets ${new Date(w.resetsAt).toLocaleString()}` : ''}`);
  }
}
