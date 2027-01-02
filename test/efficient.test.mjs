import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { addRequest } from '../.agents/skills/cletus-orchestration-efficient/scripts/requests.mjs';
import { applyEdits } from '../.agents/skills/cletus-orchestration-efficient/scripts/edits.mjs';
import { readSettings } from '../.agents/skills/cletus-orchestration-efficient/scripts/settings.mjs';
import { loadQueue, runQueue } from '../.agents/skills/cletus-orchestration-efficient/scripts/run.mjs';
import { activity, agyWindows, claudeText, claudeWindows, codexWindows } from '../.agents/skills/cletus-orchestration-efficient/scripts/usage.mjs';

// Stand-in CLI: takes the next scripted reply for its platform and role.
const FAKE = `
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const [root, host, ...args] = process.argv.slice(2);
if (args[0] === 'sandbox') { const [c, ...a] = args.slice(args.indexOf('--') + 1); process.exit(cp.spawnSync(c, a, { stdio: 'inherit' }).status); }
const input = fs.readFileSync(0, 'utf8');
const prompt = host === 'agy' ? JSON.parse(input).message.content : input;
const edit = host === 'codex' ? args.includes('workspace-write') : host === 'agy' ? args.some((a) => a.includes('"files"')) : args.includes('acceptEdits');
const file = path.join(root, host + (edit ? '-build' : '-review') + '.json');
const queue = JSON.parse(fs.readFileSync(file, 'utf8'));
const r = queue.shift() ?? { fail: 'no scripted reply left' };
fs.writeFileSync(file, JSON.stringify(queue));
fs.appendFileSync(path.join(root, 'calls.jsonl'), JSON.stringify({ host, edit, prompt, args, cwd: process.cwd(), value: fs.existsSync('value.txt') ? fs.readFileSync('value.txt', 'utf8') : null }) + '\\n');
if (r.fail) { console.error(r.fail); process.exit(1); }
for (const [l, to] of Object.entries(r.links ?? {})) fs.symlinkSync(to, l, 'junction');
if (host !== 'agy' || !edit) for (const [f, text] of Object.entries(r.files ?? {})) text === null ? fs.rmSync(f) : fs.writeFileSync(f, text);
const text = edit ? r.say ?? 'done' : JSON.stringify({ verdict: r.blockers ? 'changes' : 'pass', blockers: r.blockers ?? [], notes: r.notes ?? '' });
const edits = r.edits ?? Object.entries(r.files ?? {}).map(([f, t]) => (t === null ? { path: f, action: 'delete' } : { path: f, action: 'write', content: t }));
if (host === 'agy') console.log(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', structured_output: edit ? { reply: text, files: edits } : JSON.parse(text), usage: { input_tokens: 10, cache_read_tokens: 30, output_tokens: 5 } } }));
else if (host === 'codex') {
  fs.writeFileSync(args[args.indexOf('-o') + 1], text);
  console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 80, output_tokens: 5 } }));
} else { if (r.model) console.log(JSON.stringify({ type: 'assistant', message: { model: r.model, content: [] } })); console.log(JSON.stringify({ type: 'result', is_error: false, result: text, structured_output: edit ? undefined : JSON.parse(text), usage: { input_tokens: 1, cache_read_input_tokens: 50, output_tokens: 5 } })); }
`;
const GOOD = { files: { 'value.txt': 'good' } };
const CALM = [{ name: 'five_hour', used: 10, resetsAt: null }];

function setup(t, { tasks = [{ id: 'one' }], script = {}, queue = {}, usage, model, hosts = ['codex', 'claude'], settings = { platforms: ['codex', 'claude', 'agy'] } } = {}) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'autopilot-')));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', '1+x@users.noreply.github.com');
  git('config', 'user.name', 'X');
  git('config', 'core.autocrlf', 'false');
  writeFileSync(join(repo, 'value.txt'), 'old');
  writeFileSync(join(repo, 'check.cjs'), `const v = require('node:fs').readFileSync('value.txt', 'utf8'); if (v.startsWith('broken')) { console.error('value is broken'); process.exit(1); }`);
  writeFileSync(join(repo, 'package.json'), '{"scripts":{"test":"node check.cjs"}}');
  git('add', '-A');
  git('commit', '-qm', 'start');
  writeFileSync(join(root, 'brief.md'), 'Make the value good.');
  writeFileSync(join(root, 'fake.cjs'), FAKE);
  for (const f of ['codex-build', 'codex-review', 'claude-build', 'claude-review', 'agy-build', 'agy-review']) writeFileSync(join(root, f + '.json'), JSON.stringify(script[f] ?? []));
  const file = join(root, 'queue.json');
  writeFileSync(file, JSON.stringify({ name: 'demo', repo, sandbox: 'none', tests: ['node check.cjs'], tasks: tasks.map((x) => ({ title: `Task ${x.id}`, brief: 'brief.md', ...x })), ...queue }));
  const clock = { t: 1_800_000_000_000, sleeps: [] };
  const deps = {
    bins: Object.fromEntries(hosts.map((h) => [h, [process.execPath, join(root, 'fake.cjs'), root, h]])),
    model, settings,
    usage: async (h) => (usage ? usage(h, clock) : CALM),
    now: () => (clock.t += 1), sleep: async (until) => { clock.sleeps.push(until); clock.t = until; }, log: () => {},
  };
  return {
    root, repo, git, clock, settings,
    run: (options) => runQueue(file, { ...options, deps }),
    calls: () => (existsSync(join(root, 'calls.jsonl')) ? readFileSync(join(root, 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []),
    script: (name, replies) => writeFileSync(join(root, name + '.json'), JSON.stringify(replies)),
    show: (path) => git('show', `autopilot/demo:${path}`),
  };
}

describe('autopilot', { concurrency: 6 }, () => {
test('a passing task lands on the queue branch and leaves your branch alone', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  const before = s.git('rev-parse', 'main');
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason);
  assert.equal(s.show('value.txt'), 'good');
  assert.equal(s.git('rev-parse', 'main'), before);
  assert.equal(s.git('status', '--porcelain'), '');
  assert.deepEqual(s.git('branch', '--format=%(refname:short)').split('\n'), ['autopilot/demo', 'main']);
  assert.deepEqual(status.tasks[0].tokens.builder, { input: 100, cached: 80, output: 5 });
  assert.match(readFileSync(join(s.repo, '.orchestration/autopilot/demo/summary.md'), 'utf8'), /1 of 1 tasks passed/);
  assert.ok(!existsSync(join(s.repo, '.orchestration/autopilot/lock')));
});

test('the summary keeps whole review notes and adds up the tokens', async (t) => {
  const notes = `No blockers.\n\n- ${'x'.repeat(700)}\n- Minor: focus moves back`;
  const s = setup(t, { tasks: [{ id: 'one' }, { id: 'two' }], script: { 'codex-build': [GOOD, { files: { 'two.txt': '2' } }], 'claude-review': [{ notes }, {}] } });
  const { status } = await s.run();
  assert.deepEqual(status.tasks.map((x) => x.status), ['passed', 'passed'], status.tasks[1].reason);
  const text = readFileSync(join(s.repo, '.orchestration/autopilot/demo/summary.md'), 'utf8');
  assert.match(text, /^    - Minor: focus moves back$/m);
  assert.match(text, /^Tokens in total: builder .+; reviewer /m);
});

const claudeFull = (h, clock) => (h === 'claude' ? [{ name: 'five_hour', used: 90, resetsAt: clock.t + 3_600_000 }] : CALM);
test('the status names each model and what it is doing, without commands or text', async (t) => {
  assert.equal(activity({ type: 'item.started', item: { type: 'file_change', changes: [{ path: 'C:\\\\shop\\\\a.ts' }, { path: '/shop/b.ts' }] } }), 'Editing a.ts and 1 more');
  assert.equal(activity({ type: 'item.started', item: { type: 'command_execution', command: 'secret' } }), 'Running a command');
  assert.equal(activity({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/shop/a.ts' } }] } }), 'Reading a.ts');
  assert.equal(activity({ event: 'step_update', step_update: { state: 'ACTIVE', tool_name: 'read_file', tool_info: { parameters: { Path: 'C:\\\\shop\\\\a.ts' } } } }), 'Reading a.ts');
  assert.equal(activity({ type: 'assistant', message: { content: [{ type: 'text', text: 'secret' }] } }), undefined);
  const s = setup(t, { tasks: [{ id: 'one', risk: 'high' }], model: (h) => h + '-default', script: { 'codex-build': [GOOD], 'claude-review': [{ model: 'claude-opus-9-1' }] } });
  const { status } = await s.run();
  assert.deepEqual(status.tasks[0].models, { builder: 'codex-default', reviewer: 'claude-opus-9-1' });
  assert.equal(status.tasks[0].doing, undefined);
});

test('Gemini reviews when Claude is near its limit, with every write denied', async (t) => {
  const s = setup(t, { hosts: ['codex', 'claude', 'agy'], usage: claudeFull, script: { 'codex-build': [GOOD], 'agy-review': [{}] } });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason);
  assert.equal(status.tasks[0].reviewer, 'agy');
  assert.deepEqual(status.tasks[0].tokens.reviewer, { input: 40, cached: 30, output: 5 });
  assert.deepEqual(s.clock.sleeps, []);
  const call = s.calls().at(-1);
  const { deny } = JSON.parse(call.args[call.args.indexOf('--settings') + 1]).permissions;
  for (const rule of ['write_file(*)', 'command(*)', 'mcp(*)']) assert.ok(deny.includes(rule), rule);
  assert.ok(!call.args.includes('--dangerously-skip-permissions'));
  assert.ok(!call.cwd.startsWith(s.root), 'it does not start inside the project');
  assert.ok(!existsSync(call.cwd), 'its empty folder is removed');
});

test('Gemini is never used for high-risk work, and is only a backup', async (t) => {
  const high = setup(t, { hosts: ['codex', 'claude', 'agy'], usage: (h, clock) => (clock.sleeps.length ? CALM : claudeFull(h, clock)), tasks: [{ id: 'one', risk: 'high' }], script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  assert.equal((await high.run()).status.tasks[0].reviewer, 'claude');
  assert.equal(high.clock.sleeps.length, 1, 'it waits for Claude');
  const normal = setup(t, { hosts: ['codex', 'claude', 'agy'], script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  assert.equal((await normal.run()).status.tasks[0].reviewer, 'claude');
  // If its usage cannot be read, the run waits for Claude as it would without Gemini.
  const unread = setup(t, { hosts: ['codex', 'claude', 'agy'], usage: (h, clock) => (h === 'agy' ? null : clock.sleeps.length ? CALM : claudeFull(h, clock)), script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  assert.equal((await unread.run()).status.tasks[0].reviewer, 'claude');
});

test('a Gemini review that changes the project is not accepted', async (t) => {
  const s = setup(t, { hosts: ['codex', 'claude', 'agy'], usage: claudeFull, script: { 'codex-build': [GOOD] } });
  s.script('agy-review', [{ files: { [join(s.repo, '.orchestration/worktrees/demo_one/value.txt')]: 'changed' } }]);
  const { status } = await s.run();
  assert.equal(status.tasks[0].status, 'parked');
  assert.match(status.tasks[0].reason, /Files changed while Gemini/);
});

const ask = (s, request) => addRequest(join(s.repo, '.orchestration/autopilot/demo'), request);
// A builder reply that also leaves a request, as if someone pressed a button during that step.
const press = (request) => ({ ['../../autopilot/demo/requests/1.json']: JSON.stringify(request) });

test('an answer from the page reaches the builder and reviewer, even while the run is busy', async (t) => {
  const s = setup(t, {
    tasks: [{ id: 'one' }, { id: 'two', after: ['one'] }, { id: 'three' }],
    script: {
      'codex-build': [{ say: 'BLOCKED: which colour?' }, { files: { 'value.txt': 'good', ...press({ action: 'retry', task: 'one', answer: 'Use blue.' }) } }, { files: { 'value.txt': 'blue' } }, { files: { 'value.txt': 'navy' } }],
      'claude-review': [{}, {}, {}],
    },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason);
  assert.deepEqual(status.tasks.map((x) => x.status), ['passed', 'passed', 'passed']);
  assert.equal(s.show('value.txt'), 'navy');
  assert.deepEqual(s.calls().map((c) => c.prompt.includes('Use blue.')), [false, false, false, true, true, false, false]);
});

test('pausing keeps finished work, and resuming does not pay for it again', async (t) => {
  const s = setup(t, { script: { 'codex-build': [{ files: { ...GOOD.files, ...press({ action: 'pause' }) } }], 'claude-review': [{}] } });
  const first = await s.run();
  assert.equal(first.code, 3);
  assert.equal(first.status.state, 'paused');
  assert.match(first.status.reason, /Paused from the progress page/);
  assert.equal(first.status.pausing, undefined);
  assert.equal(s.calls().length, 1);
  ask(s, { action: 'pause' }); // left over, so it must not stop the next run
  const second = await s.run();
  assert.equal(second.code, 0, second.status.reason);
  assert.deepEqual(s.calls().map((c) => c.edit), [true, false]);
});

test('a resumed run finishes saved work before an earlier task that was answered', async (t) => {
  const s = setup(t, {
    tasks: [{ id: 'one' }, { id: 'two' }],
    script: { 'codex-build': [{ say: 'BLOCKED: which colour?' }, { files: { ...GOOD.files, ...press({ action: 'pause' }) } }, { files: { 'value.txt': 'blue' } }], 'claude-review': [{}, {}] },
  });
  assert.equal((await s.run()).code, 3);
  ask(s, { action: 'retry', task: 'one', answer: 'Blue' });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason);
  assert.equal(s.calls().filter((c) => c.edit).length, 3);
});

test('stopping ends the current step at once and the run can resume', async (t) => {
  const s = setup(t, { queue: { tests: ['node slow.cjs'] }, script: { 'codex-build': [{ files: { 'value.txt': 'slow', ...press({ action: 'stop' }) } }, GOOD], 'claude-review': [{}] } });
  writeFileSync(join(s.repo, 'slow.cjs'), "if (require('node:fs').readFileSync('value.txt', 'utf8') === 'slow') setTimeout(() => {}, 60_000);");
  s.git('add', '-A');
  s.git('commit', '-qm', 'slow test');
  const started = Date.now();
  const first = await s.run();
  assert.equal(first.code, 2);
  assert.equal(first.status.state, 'stopped');
  assert.equal(first.status.tasks[0].status, 'pending');
  assert.ok(Date.now() - started < 30_000);
  const second = await s.run();
  assert.equal(second.code, 0, second.status.reason);
  assert.equal(s.show('value.txt'), 'good');
});

test('a skipped task is left out, holds back what needs it, and can be put back', async (t) => {
  const s = setup(t, { tasks: [{ id: 'one' }, { id: 'two' }, { id: 'three', after: ['two'] }], script: { 'codex-build': [{ files: { ...GOOD.files, ...press({ action: 'skip', task: 'two' }) } }], 'claude-review': [{}] } });
  const { status } = await s.run();
  assert.deepEqual(status.tasks.map((x) => x.status), ['passed', 'skipped', 'blocked']);
  s.script('codex-build', [{ files: { 'value.txt': 'b' } }, { files: { 'value.txt': 'c' } }]);
  s.script('claude-review', [{}, {}]);
  ask(s, { action: 'retry', task: 'two' });
  const again = await s.run();
  assert.equal(again.code, 0, again.status.reason);
  assert.equal(s.show('value.txt'), 'c');
});

test('a parked task blocks its dependents, and independent work continues', async (t) => {
  const s = setup(t, {
    tasks: [{ id: 'one' }, { id: 'two', after: ['one'] }, { id: 'three' }],
    script: { 'codex-build': [{ files: { 'value.txt': 'half' }, say: 'BLOCKED: which colour?' }, GOOD], 'claude-review': [{}] },
  });
  const { code, status } = await s.run();
  assert.equal(code, 2);
  assert.deepEqual(status.tasks.map((x) => x.status), ['parked', 'blocked', 'passed']);
  assert.match(status.tasks[0].reason, /which colour/);
  assert.equal(s.show('value.txt'), 'good');

  // Retrying keeps the old attempt on its own branch and unblocks the dependent.
  s.script('codex-build', [{ files: { 'value.txt': 'better' } }, { files: { 'value.txt': 'best' } }]);
  s.script('claude-review', [{}, {}]);
  const again = await s.run({ retry: 'one' });
  assert.equal(again.code, 0, again.status.reason);
  assert.equal(s.show('value.txt'), 'best');
  const old = s.git('branch', '--list', 'autopilot/demo_one_old_*', '--format=%(refname:short)');
  assert.equal(s.git('show', `${old}:value.txt`), 'half');
});

test('test failures and review findings have separate limits, and a recheck sees only the fix', async (t) => {
  const s = setup(t, {
    script: {
      'codex-build': [{ files: { 'value.txt': 'broken1' } }, { files: { 'value.txt': 'broken2' } }, { files: { 'value.txt': 'first' } }, { files: { 'value.txt': 'second' } }, { files: { 'value.txt': 'third' } }],
      'claude-review': [{ blockers: ['F1 wrong'] }, { blockers: ['F2 wrong'] }, {}],
    },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.equal(status.tasks[0].testFixes, 2);
  assert.equal(status.tasks[0].reviewFixes, 2);
  const reviews = s.calls().filter((c) => !c.edit);
  assert.match(reviews[1].prompt, /-first[\s\S]*\+second/);
  assert.doesNotMatch(reviews[1].prompt, /^-old/m);
  assert.match(reviews[1].prompt, /F1 wrong/);
  assert.match(s.calls()[1].prompt, /value is broken/);
});

test('a task parks when its review fixes run out', async (t) => {
  const s = setup(t, { queue: { maxReviewFixes: 1 }, script: { 'codex-build': [GOOD, { files: { 'value.txt': 'x' } }], 'claude-review': [{ blockers: ['a'] }, { blockers: ['b'] }] } });
  const { status } = await s.run();
  assert.equal(status.tasks[0].status, 'parked');
  assert.equal(status.tasks[0].kind, 'quality');
  assert.equal(s.show('value.txt'), 'old');
});

for (const [name, files, reason] of [
  ['deleted files', { 'value.txt': null }, /deleted/],
  ['new packages', { 'package.json': '{"scripts":{"test":"node check.cjs"},"dependencies":{"x":"1"}}' }, /Packages/],
  ['changed test scripts', { 'package.json': '{"scripts":{"test":"exit 0"}}' }, /scripts/],
  ['lockfiles', { 'package-lock.json': '{}' }, /Lockfile/],
]) {
  test(`parks on ${name}`, async (t) => {
    const s = setup(t, { script: { 'codex-build': [{ files }] } });
    const { status } = await s.run();
    assert.equal(status.tasks[0].status, 'parked');
    assert.match(status.tasks[0].reason, reason);
  });
}

test('tests that also pass on the old code are sent back', async (t) => {
  const weak = 'process.exit(0)';
  const strong = `process.exit(require('node:fs').readFileSync('value.txt', 'utf8') === 'old' ? 1 : 0)`;
  const s = setup(t, {
    queue: { proof: [{ match: '\\.test\\.cjs$', run: 'node {files}' }] },
    script: { 'codex-build': [{ files: { 'value.txt': 'good', 'a.test.cjs': weak } }, { files: { 'a.test.cjs': strong } }], 'claude-review': [{}] },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.equal(status.tasks[0].proof, 'yes');
  assert.match(s.calls()[1].prompt, /also pass on the old code/);
  assert.equal(s.show('value.txt'), 'good');
});

// Fails on the old value, and on any value the requirements do not allow.
const wants = (value) => `process.exit(require('node:fs').readFileSync('value.txt', 'utf8') === '${value}' ? 0 : 1)`;
const LOCKED = { tasks: [{ id: 'one', risk: 'high' }], queue: { tests: ['node check.cjs', 'node a.test.cjs'], proof: [{ match: '\\.test\\.cjs$', run: 'node {files}' }] } };
// The starting point needs a passing test file for the queue's own test command.
function locked(t, script, extra = {}) {
  const s = setup(t, { ...LOCKED, ...extra, queue: { ...LOCKED.queue, ...extra.queue }, script });
  writeFileSync(join(s.repo, 'a.test.cjs'), wants('old'));
  s.git('add', '-A');
  s.git('commit', '-qm', 'first test');
  return s;
}
const writes = (value) => ({ files: { 'a.test.cjs': wants(value) } });
const model = (c) => c.args[c.args.indexOf(c.host === 'codex' ? '-m' : '--model') + 1];
const modelOf = (c) => (c.args.includes('-m') || c.args.includes('--model') ? model(c) : undefined);

test('high-risk tests are written first by a separate session, and the builder cannot change them', async (t) => {
  const s = locked(t, {
    'claude-build': [writes('good'), {}],
    'codex-build': [{ files: { 'value.txt': 'bad', 'a.test.cjs': 'process.exit(0)' } }, { files: { 'value.txt': 'good', 'b.test.cjs': wants('good') } }],
    'claude-review': [{}],
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.deepEqual(s.calls().map((c) => c.host + (c.edit ? '' : ' review')), ['claude', 'claude', 'codex', 'codex', 'claude review']);
  assert.equal(s.show('a.test.cjs'), wants('good'));
  assert.equal(s.show('b.test.cjs'), wants('good'));
  const [write, look, build, fix, review] = s.calls().map((c) => c.prompt);
  assert.match(write, /Make the value good/);
  assert.match(look, /On the old code they gave the output below[\s\S]*exit 1/);
  assert.match(build, /locked[\s\S]*TEST WRONG/);
  assert.match(fix, /locked tests were undone: a\.test\.cjs/);
  assert.match(review, /from the requirements alone: a\.test\.cjs/);
  assert.equal(status.tasks[0].proof, 'yes');
  assert.equal(status.tasks[0].tokens.tester.output, 10);
  assert.equal(status.tasks[0].models.tester, 'opus');
});

test('only high-risk tasks with a proof command get a tester, unless the queue says otherwise', async (t) => {
  for (const [task, expected] of [[{ risk: 'normal' }, false], [{ risk: 'high', testsFirst: false }, false], [{ risk: 'high', proof: false }, false], [{ risk: 'normal', testsFirst: true }, true]]) {
    const s = locked(t, { 'claude-build': [writes('good'), {}], 'codex-build': [{ files: { 'value.txt': 'good', 'a.test.cjs': wants('good') } }], 'claude-review': [{}] }, { tasks: [{ id: 'one', ...task }] });
    const { code, status } = await s.run();
    assert.equal(code, 0, status.tasks[0].reason);
    assert.equal(s.calls()[0].host === 'claude', expected, JSON.stringify(task));
  }
});

test('a tester that writes weak tests or touches the project is sent back, and parks if it never works', async (t) => {
  const s = locked(t, {
    'claude-build': [{}, { files: { 'a.test.cjs': 'process.exit(0)' } }, { files: { 'a.test.cjs': wants('good'), 'value.txt': 'good' } }, { files: { 'value.txt': 'old' } }],
  });
  const { status } = await s.run();
  assert.equal(status.tasks[0].status, 'parked');
  assert.equal(status.tasks[0].kind, 'quality');
  assert.match(status.tasks[0].reason, /could not write tests/);
  const prompts = s.calls().map((c) => c.prompt);
  assert.match(prompts[1], /no tests yet/);
  assert.match(prompts[2], /all of them pass on the old code/);
  assert.match(prompts[3], /Undo your changes to these files.*value\.txt/);
  assert.equal(s.calls().filter((c) => c.host === 'codex').length, 0);
  assert.equal(s.show('value.txt'), 'old');
});

test('a tester with an open question parks the task before anything is built', async (t) => {
  const s = locked(t, { 'claude-build': [{ say: 'BLOCKED: good or great?' }] });
  const { status } = await s.run();
  assert.match(status.tasks[0].reason, /good or great/);
  assert.equal(s.calls().length, 1);
});

test('the tester corrects a disputed test without seeing the work of the builder', async (t) => {
  const s = locked(t, {
    'claude-build': [writes('goood'), {}, writes('good'), {}],
    'codex-build': [{ files: { 'value.txt': 'good', 'c.txt': 'kept' }, say: 'TEST WRONG: a.test.cjs wants goood' }, { files: { 'd.txt': 'more' } }],
    'claude-review': [{}],
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  const again = s.calls()[3];
  assert.match(again.prompt, /wants goood/);
  assert.equal(again.value, 'old');
  assert.equal(s.calls()[5].value, 'good', 'the builder gets its work back');
  assert.equal(s.show('a.test.cjs'), wants('good'));
  assert.equal(s.show('c.txt'), 'kept');
  assert.doesNotMatch(s.git('log', '--format=%s', 'autopilot/demo'), /Unfinished/);
});

test('a second dispute goes to the user with both sides', async (t) => {
  const s = locked(t, {
    'claude-build': [writes('good'), {}, { say: 'The brief says good.' }],
    'codex-build': [{ files: { 'value.txt': 'great' }, say: 'TEST WRONG: it wants good' }, { say: 'TEST WRONG: still' }],
  });
  const { status } = await s.run();
  assert.equal(status.tasks[0].status, 'parked');
  assert.match(status.tasks[0].reason, /still[\s\S]*The brief says good/);
  assert.match(s.calls()[4].prompt, /kept the tests: The brief says good/);
});

test('a disputed test goes to another tool if the one that wrote it was turned off since', async (t) => {
  const settings = { platforms: ['codex', 'claude', 'agy'] };
  const s = locked(t, {
    'claude-build': [writes('goood'), { files: press({ action: 'pause' }) }],
    'codex-build': [{ files: { 'value.txt': 'good' }, say: 'TEST WRONG: a.test.cjs wants goood' }, {}],
    'agy-build': [writes('good'), {}], 'agy-review': [{}],
  }, { hosts: ['codex', 'claude', 'agy'], settings });
  assert.equal((await s.run()).code, 3);
  const earlier = s.calls().length;
  settings.platforms = ['codex', 'agy'];
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason ?? status.reason);
  assert.ok(s.calls().slice(earlier).every((c) => c.host !== 'claude'));
  assert.equal(status.tasks[0].tester, 'agy');
  assert.equal(s.show('a.test.cjs'), wants('good'));
});

test('a run paused after the tests are written does not write them again', async (t) => {
  const s = locked(t, { 'claude-build': [writes('good'), { files: press({ action: 'pause' }) }], 'codex-build': [{ files: { 'value.txt': 'good' } }], 'claude-review': [{}] });
  assert.equal((await s.run()).code, 3);
  assert.equal(s.calls().length, 2);
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason ?? status.reason);
  assert.deepEqual(s.calls().slice(2).map((c) => c.host), ['codex', 'claude']);
  assert.match(s.calls()[2].prompt, /locked/);
});

test('easier work starts on a cheaper builder and moves up when the review finds problems', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD, { files: { 'value.txt': 'better' } }], 'claude-review': [{ blockers: ['F1'] }, {}] } });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.deepEqual(s.calls().filter((c) => c.edit).map(modelOf), ['gpt-6.2-sol', undefined]);
  const high = setup(t, { tasks: [{ id: 'one', risk: 'high' }], script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  await high.run();
  assert.equal(modelOf(high.calls()[0]), undefined);
});

test('the model you choose wins, and a missing cheaper model falls back to the usual one', async (t) => {
  const one = setup(t, { queue: { models: { codex: 'mine' } }, script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  await one.run();
  assert.equal(modelOf(one.calls()[0]), 'mine');
  const s = setup(t, { tasks: [{ id: 'one' }, { id: 'two' }], queue: { models: { codex: 'mine', easyCodex: 'small' } }, script: { 'codex-build': [{ fail: "The 'small' model is not supported on this account" }, GOOD, { files: { 'value.txt': 'b' } }], 'claude-review': [{}, {}] } });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason);
  assert.deepEqual(s.calls().filter((c) => c.edit).map(modelOf), ['small', 'mine', 'mine']);
});

test('a platform near its limit hands work to the other one', async (t) => {
  const s = setup(t, {
    usage: (h, clock) => [{ name: 'five_hour', used: h === 'codex' && clock.t < 1_800_000_500_000 ? 85 : 10, resetsAt: 1_800_000_500_000 }],
    script: { 'claude-build': [GOOD], 'codex-review': [{}] },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.equal(status.tasks[0].builder, 'claude');
  assert.equal(status.tasks[0].reviewer, 'codex');
  assert.equal(s.clock.sleeps.length, 1); // the Codex review waited for its reset
});

test('high-risk work waits for its reviewer instead of swapping', async (t) => {
  const reset = 1_800_000_500_000;
  const s = setup(t, {
    tasks: [{ id: 'one', risk: 'high' }],
    usage: (h, clock) => [{ name: 'five_hour', used: h === 'codex' && clock.t < reset ? 85 : 10, resetsAt: reset }],
    script: { 'codex-build': [GOOD], 'claude-review': [{}] },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.equal(status.tasks[0].builder, 'codex');
  assert.deepEqual(s.clock.sleeps, [reset + 60_000]);
});

test('a long wait or unreadable usage pauses the run, which can resume', async (t) => {
  let windows = [{ name: 'seven_day', used: 90, resetsAt: 1_800_000_000_000 + 3 * 86_400_000 }];
  const s = setup(t, { usage: () => windows, script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  const paused = await s.run();
  assert.equal(paused.code, 3);
  assert.equal(paused.status.state, 'paused');
  assert.equal(paused.status.tasks[0].status, 'pending');
  windows = null;
  assert.equal((await s.run()).code, 3);
  assert.equal(s.calls().length, 0);
  windows = CALM;
  assert.equal((await s.run()).code, 0);
});

test('hitting a limit during a step waits and tries that step again', async (t) => {
  let hit = false;
  const s = setup(t, {
    usage: (h, clock) => [{ name: 'five_hour', used: h === 'codex' && s.calls().length === 1 && !hit ? ((hit = clock.t), 100) : 10, resetsAt: clock.t + 1000 }],
    script: { 'codex-build': [{ fail: 'You have hit your usage limit' }, GOOD], 'claude-review': [{}] },
  });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
});

test('two tool failures in a row stop the run', async (t) => {
  const s = setup(t, { tasks: [{ id: 'one' }, { id: 'two' }, { id: 'three' }] });
  const { code, status } = await s.run();
  assert.equal(code, 2);
  assert.deepEqual(status.tasks.map((x) => x.status), ['parked', 'parked', 'pending']);
});

test('nothing starts when the tests already fail or the sandbox leaks', async (t) => {
  const s = setup(t, { queue: { sandbox: 'codex' } });
  const leak = await s.run();
  assert.match(leak.status.reason, /write outside/); // the stand-in sandbox confines nothing
  const b = setup(t, { queue: { tests: ['node missing.cjs'] } });
  assert.match((await b.run()).status.reason, /already fail/);
  assert.equal(s.calls().length + b.calls().length, 0);
});

test('design review uses Codex read-only', async (t) => {
  const s = setup(t, { script: { 'codex-review': [{ blockers: ['no backup'] }] } });
  assert.equal((await s.run({ design: join(s.root, 'brief.md') })).code, 2);
  assert.ok(s.calls()[0].args.includes('read-only'));
});

test('a tool turned off during a run gets no more work', async (t) => {
  const settings = { platforms: ['codex', 'claude', 'agy'] };
  const s = setup(t, { hosts: ['codex', 'claude', 'agy'], settings, script: { 'codex-build': [GOOD], 'agy-review': [{}] }, usage: (h) => { if (s?.calls().length) settings.platforms = ['codex', 'agy']; return CALM; } });
  const { code, status } = await s.run();
  assert.equal(code, 3);
  assert.match(status.reason, /Claude Code was turned off/);
  assert.equal((await s.run()).code, 0);
  assert.deepEqual(s.calls().map((c) => c.host), ['codex', 'agy']);
});

test('Antigravity is not asked to correct its edits after it was turned off, and a new email choice pauses the run', async (t) => {
  const wrong = { edits: [{ path: 'value.txt', action: 'change', changes: [{ find: 'missing', replace: 'good' }] }] };
  const s = setup(t, { hosts: ['agy'], settings: { get platforms() { return s?.calls().length ? ['codex'] : ['agy']; } }, script: { 'agy-build': [wrong, GOOD] } });
  const off = await s.run();
  assert.equal(off.code, 3);
  assert.match(off.status.reason, /Antigravity was turned off/);
  assert.equal(s.calls().length, 1);
  const e = setup(t, { settings: { platforms: ['codex', 'claude'], get gitPrivacy() { return e?.calls().length ? 'noreply' : 'existing'; } }, script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  const changed = await e.run();
  assert.equal(changed.code, 3);
  assert.match(changed.status.reason, /email in commits changed/);
  assert.equal(e.calls().length, 1);
  // The same for the choice saved in the project.
  const own = setup(t, { settings: { platforms: ['codex', 'claude'], gitPrivacy: 'ask' }, script: { 'codex-build': [GOOD], 'claude-review': [{}] }, usage: () => { if (own?.calls().length) own.git('config', 'herdr.emailPolicy', 'noreply'); return CALM; } });
  own.git('config', 'herdr.emailPolicy', 'existing');
  assert.match((await own.run()).status.reason, /email in commits changed/);
  assert.equal(own.calls().length, 1);
  // Turned off while its usage was being read.
  const late = setup(t, { settings: { platforms: ['codex', 'claude'] }, script: { 'codex-build': [GOOD] }, usage: () => { late.settings.platforms = ['claude']; return CALM; } });
  assert.match((await late.run()).status.reason, /Codex was turned off/);
  assert.equal(late.calls().length, 0);
});

test('a run that stops while a test is disputed goes on from there', async (t) => {
  let limited = true;
  const s = locked(t, {
    'claude-build': [writes('goood'), {}, { fail: 'usage limit reached', files: {} }, writes('good'), {}],
    'codex-build': [{ files: { 'value.txt': 'good', 'c.txt': 'kept' }, say: 'TEST WRONG: wants goood' }, { say: 'TEST WRONG: wants goood' }, {}],
    'claude-review': [{}],
  }, { usage: (h, clock) => (h === 'claude' && limited && s?.calls().length > 3 ? [{ name: 'weekly', used: 95, resetsAt: clock.t + 5 * 86_400_000 }] : CALM) });
  assert.equal((await s.run()).code, 3);
  assert.equal(s.calls().length, 4);
  limited = false;
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason ?? status.reason);
  assert.deepEqual(s.calls().slice(4).map((c) => c.host + (c.edit ? '' : ' review')), ['codex', 'claude', 'claude', 'codex', 'claude review']);
  assert.equal(s.show('c.txt'), 'kept');
  assert.equal(s.show('a.test.cjs'), wants('good'));
  assert.doesNotMatch(s.git('log', '--format=%s', 'autopilot/demo'), /Unfinished/);
});

test('a queue cannot make one tool review itself when another is allowed', async (t) => {
  const s = setup(t, { queue: { builders: ['codex'], reviewers: ['codex'] } });
  await assert.rejects(s.run(), /both build and review/);
  assert.equal(s.calls().length, 0);
});

test('commits use the email that was checked, even if Git has another one for the branch of the run', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{}] }, settings: { platforms: ['codex', 'claude'], gitPrivacy: 'noreply' } });
  writeFileSync(join(s.root, 'other.cfg'), '[user]\n\temail = me@example.invalid\n');
  s.git('config', 'includeIf.onbranch:autopilot/**.path', join(s.root, 'other.cfg').replaceAll('\\', '/'));
  assert.equal((await s.run()).code, 0);
  assert.deepEqual([...new Set(s.git('log', '--format=%ae %ce', 'autopilot/demo').split('\n'))], ['1+x@users.noreply.github.com 1+x@users.noreply.github.com']);
});

test('a tool turned off in setup gets no work', async (t) => {
  const near = (h, clock) => (h === 'claude' ? [{ name: 'weekly', used: 95, resetsAt: clock.t + 5 * 86_400_000 }] : CALM);
  const all = { hosts: ['codex', 'claude', 'agy'], usage: near, script: { 'codex-build': [GOOD], 'agy-review': [{}] } };
  const on = setup(t, all);
  assert.equal((await on.run()).code, 0);
  assert.ok(on.calls().some((c) => c.host === 'agy'), 'the backup reviewer is used when it is allowed');
  const off = setup(t, { ...all, settings: { platforms: ['codex', 'claude'], gitPrivacy: 'ask' } });
  assert.equal((await off.run()).code, 3, 'it pauses instead of using the tool');
  assert.ok(!off.calls().some((c) => c.host === 'agy'));
  const asked = setup(t, { ...all, queue: { reviewers: ['claude', 'agy'] }, settings: { platforms: ['codex', 'claude'], gitPrivacy: 'ask' } });
  await assert.rejects(asked.run(), /settings turn it off/);
  const one = setup(t, { hosts: ['codex'], settings: { platforms: ['claude', 'agy'] } });
  await assert.rejects(one.run(), /None of the AI tools you allow was found/);
  assert.equal(asked.calls().length + one.calls().length, 0);
});

test('every combination of tools builds, tests first and reviews, with another tool reviewing when there is one', async (t) => {
  const combos = [['codex'], ['claude'], ['agy'], ['codex', 'claude'], ['codex', 'agy'], ['claude', 'agy'], ['codex', 'claude', 'agy']];
  const made = { files: { 'a.test.cjs': "require('node:assert').equal(require('node:fs').readFileSync('value.txt', 'utf8'), 'good')" } };
  await Promise.all(combos.flatMap((platforms) => ['normal', 'high'].map(async (risk) => {
    const label = `${platforms.join('+')} ${risk}`;
    const builder = platforms.includes('codex') ? 'codex' : platforms[0];
    const other = ['claude', 'codex', 'agy'].find((h) => h !== builder && platforms.includes(h)) ?? builder;
    const script = { [`${other}-review`]: [{}] };
    const tests = risk === 'high' ? [made, { say: 'OK' }] : [];
    script[`${builder}-build`] = other === builder ? [...tests, GOOD] : [GOOD];
    if (other !== builder) script[`${other}-build`] = tests;
    // All three are installed, so this also shows that the ones turned off get nothing.
    const s = setup(t, { hosts: ['codex', 'claude', 'agy'], settings: { platforms }, script, tasks: [{ id: 'one', risk }], ...(risk === 'high' && { queue: { proof: [{ match: '\\.test\\.cjs$', run: 'node {files}' }] } }) });
    const { code, status } = await s.run();
    const task = status.tasks[0];
    assert.equal(code, 0, `${label}: ${task.reason ?? status.reason}`);
    assert.deepEqual([task.builder, task.reviewer, task.tester], [builder, other, risk === 'high' ? other : undefined], label);
    assert.ok(s.calls().every((c) => platforms.includes(c.host)), label);
    assert.equal(s.show('value.txt'), 'good');
    assert.equal(/same AI tool builds and reviews/.test(readFileSync(join(s.repo, '.orchestration/autopilot/demo/summary.md'), 'utf8')), platforms.length === 1, label);
  })));
});

test('a tool never reviews its own work just because the other one is near its limit', async (t) => {
  const s = setup(t, { usage: (h, clock) => (h === 'claude' ? [{ name: 'weekly', used: 95, resetsAt: clock.t + 5 * 86_400_000 }] : CALM), script: { 'codex-build': [GOOD], 'codex-review': [{}] } });
  assert.equal((await s.run()).code, 3);
  assert.ok(!s.calls().some((c) => !c.edit));
});

test('without Codex the sandbox is never dropped silently', async (t) => {
  const s = setup(t, { hosts: ['claude'], settings: { platforms: ['claude'] }, queue: { sandbox: 'codex' } });
  await assert.rejects(s.run(), /sandbox that comes with Codex/);
  assert.equal(s.calls().length, 0);
});

test('edits that Antigravity returns stay inside the folder, and do not half happen', (t) => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'edits-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'project'), other = join(root, 'other');
  mkdirSync(join(cwd, 'src'), { recursive: true }); mkdirSync(other); mkdirSync(join(cwd, '.git'));
  writeFileSync(join(cwd, 'src/a.txt'), 'one\r\ntwo\r\ntwo\r\n');
  writeFileSync(join(cwd, 'bin.dat'), Buffer.from([1, 0, 255]));
  symlinkSync(other, join(cwd, 'link'), 'junction');
  const fine = { path: 'src/new.txt', action: 'write', content: 'hi' };
  const bad = ['../other/x.txt', 'src/../../other/x.txt', join(other, 'x.txt'), 'link/x.txt', '.git/config', '.GIT/config', '.git./config', 'git~1/config', 'src/a.txt:stream', 'nul', 'src', '', '.'];
  for (const path of bad) {
    assert.equal(applyEdits(cwd, [fine, { path, action: 'write', content: 'x' }]).length, 1, path);
    assert.ok(!existsSync(join(cwd, 'src/new.txt')), path);
  }
  for (const f of [{ path: 'src/a.txt', action: 'change', changes: [{ find: 'two', replace: 'x' }] }, { path: 'src/a.txt', action: 'change', changes: [{ find: 'zero', replace: 'x' }] }, { path: 'src/none.txt', action: 'change', changes: [{ find: 'a', replace: 'b' }] },
    { path: 'src/none.txt', action: 'delete' }, { path: 'bin.dat', action: 'write', content: 'x' }, { path: 'src/new.txt', action: 'write' }]) assert.equal(applyEdits(cwd, [f]).length, 1, JSON.stringify(f));
  assert.equal(applyEdits(cwd, [fine, { ...fine, path: 'src/NEW.txt' }]).length, 1);
  assert.deepEqual(readdirSync(other), []);
  assert.deepEqual(applyEdits(cwd, [fine, { path: join(cwd, 'src/a.txt'), action: 'change', changes: [{ find: 'one\ntwo\n', replace: '$& 1\n' }] }, { path: 'deep/er/b.txt', action: 'write', content: 'b\n' }]), []);
  assert.equal(readFileSync(join(cwd, 'src/a.txt'), 'utf8'), '$& 1\r\ntwo\r\n');
  assert.equal(readFileSync(join(cwd, 'deep/er/b.txt'), 'utf8'), 'b\n');
  assert.deepEqual(applyEdits(cwd, [{ path: 'deep/er/b.txt', action: 'delete' }]), []);
  assert.ok(!existsSync(join(cwd, 'deep/er/b.txt')));
});

test('edits that cannot be written are refused or undone, and line endings stay as they were', (t) => {
  const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), 'edits-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (path, content = 'x') => ({ path, action: 'write', content }), read = (f) => readFileSync(join(cwd, f), 'utf8');
  writeFileSync(join(cwd, 'value.txt'), 'old');
  for (const batch of [[write('first.txt'), write('value.txt/new.js')], [write('a'), write('a/b.txt')], [write('a/b.txt'), write('a')], [{ path: 'value.txt', action: 'delete' }, write('value.txt/new.js')]]) {
    assert.equal(applyEdits(cwd, batch).length, 1, JSON.stringify(batch));
    assert.deepEqual(readdirSync(cwd), ['value.txt']);
  }
  for (const name of ['.g\u200cit/config', 'a\u00ad.txt']) assert.equal(applyEdits(cwd, [write(name)]).length, 1);
  assert.equal(applyEdits(cwd, [write('caf\u00e9.txt'), write('cafe\u0301.txt')]).length, 1);
  assert.deepEqual(readdirSync(cwd), ['value.txt']);
  // A hard link shares its contents with a file elsewhere, which must stay as it is.
  const elsewhere = realpathSync.native(mkdtempSync(join(tmpdir(), 'shared-'))), shared = join(elsewhere, 'shared.txt');
  t.after(() => rmSync(elsewhere, { recursive: true, force: true }));
  writeFileSync(shared, 'mine');
  linkSync(shared, join(cwd, 'linked.txt'));
  assert.deepEqual(applyEdits(cwd, [write('linked.txt', 'new')]), []);
  assert.deepEqual([read('linked.txt'), readFileSync(shared, 'utf8')], ['new', 'mine']);
  rmSync(join(cwd, 'linked.txt'));
  if (existsSync(join(cwd, 'VALUE.TXT'))) { // names ignore case here
    assert.deepEqual(applyEdits(cwd, [write('VALUE.TXT', 'old')]), []);
    assert.deepEqual(readdirSync(cwd), ['value.txt']);
  }
  if (process.platform !== 'win32') {
    chmodSync(join(cwd, 'value.txt'), 0o700);
    assert.deepEqual(applyEdits(cwd, [write('value.txt', 'old')]), []);
    assert.equal(lstatSync(join(cwd, 'value.txt')).mode & 0o777, 0o700);
  }
  // Something else makes a folder where a new file should go, after that name was checked.
  const late = { path: 'z.txt', action: 'write', get content() { mkdirSync(join(cwd, 'late.txt'), { recursive: true }); writeFileSync(join(cwd, 'late.txt/keep'), 'keep'); return 'z'; } };
  const r = applyEdits(cwd, [write('value.txt', 'new'), write('deep/er/b.txt'), write('late.txt'), late]);
  assert.match(r.join(), /late\.txt could not be written/);
  assert.deepEqual([readdirSync(cwd), read('value.txt'), read('late.txt/keep')], [['late.txt', 'value.txt'], 'old', 'keep']);
  rmSync(join(cwd, 'late.txt'), { recursive: true });
  // If the originals cannot be put back, they are kept, newer files stay, and Git ignores the folder.
  execFileSync('git', ['init', '-q'], { cwd });
  const stuck = { path: 'z.txt', action: 'write', get content() { mkdirSync(join(cwd, 'late.txt'), { recursive: true }); return 'z'; } };
  rmSync(join(cwd, 'value.txt')); writeFileSync(join(cwd, 'value.txt'), 'private');
  const { reverse } = Array.prototype; // called once, just before undoing: that is when another program saves the file
  Array.prototype.reverse = function () { writeFileSync(join(cwd, 'value.txt'), 'newer'); return reverse.call(this); };
  try { assert.throws(() => applyEdits(cwd, [{ path: 'value.txt', action: 'delete' }, write('late.txt'), stuck]), /original files are in/); } finally { Array.prototype.reverse = reverse; }
  const left = readdirSync(cwd).find((f) => f.startsWith('.cletus-edits-'));
  assert.deepEqual([read('value.txt'), read(join(left, '0.old'))], ['newer', 'private']);
  assert.doesNotMatch(execFileSync('git', ['status', '--porcelain', '-uall'], { cwd, encoding: 'utf8' }), /cletus-edits/);

  const change = (find, replace) => applyEdits(cwd, [{ path: 'mixed.txt', action: 'change', changes: [{ find, replace }] }]);
  writeFileSync(join(cwd, 'mixed.txt'), 'a\nb\r\nc\nd\n');
  assert.deepEqual(change('c', 'C'), []);
  assert.equal(read('mixed.txt'), 'a\nb\r\nC\nd\n');
  assert.deepEqual(change('b\nC\n', 'b\nnew\nC\n'), []);
  assert.equal(read('mixed.txt'), 'a\nb\r\nnew\nC\nd\n');
  assert.deepEqual(change('a\nb\n', ''), []);
  assert.equal(read('mixed.txt'), 'new\nC\nd\n');
  writeFileSync(join(cwd, 'mixed.txt'), 'a\r\nb\r\n');
  assert.deepEqual(change('a\n', 'a\nc\n'), []);
  assert.equal(read('mixed.txt'), 'a\r\nc\r\nb\r\n');
});

test('edits that do not fit go back to Antigravity, and a build that never fits is parked', async (t) => {
  const wrong = { edits: [{ path: 'value.txt', action: 'change', changes: [{ find: 'missing', replace: 'good' }] }] };
  const out = { edits: [{ path: '../escaped.txt', action: 'write', content: 'x' }] };
  const only = { hosts: ['codex', 'agy'], settings: { platforms: ['agy'] } };
  const s = setup(t, { ...only, script: { 'agy-build': [wrong, GOOD], 'agy-review': [{}] } });
  assert.equal((await s.run()).code, 0);
  assert.match(s.calls()[1].prompt, /none were made.*value\.txt has 0 places/s);
  const never = setup(t, { ...only, script: { 'agy-build': Array(6).fill(out) } });
  const { code, status } = await never.run();
  assert.equal(code, 2);
  assert.match(status.tasks[0].reason, /outside the project/);
  assert.ok(!existsSync(join(never.repo, '.orchestration/worktrees/escaped.txt')));
});

test('a private email choice stops the run before any commit', async (t) => {
  const run = async (gitPrivacy, email, local) => {
    const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{}] }, settings: { platforms: ['codex', 'claude'], gitPrivacy } });
    s.git('config', 'user.email', email);
    if (local) s.git('config', 'herdr.emailPolicy', local);
    const { code, status } = await s.run();
    return { code, reason: status.reason, calls: s.calls().length };
  };
  const real = 'me@example.invalid', hidden = '1+x@users.noreply.github.com';
  for (const args of [['noreply', real], ['ask', real, 'noreply'], ['existing', real, 'noreply']]) {
    const r = await run(...args);
    assert.equal(r.code, 2);
    assert.match(r.reason, /keep your email private/);
    assert.ok(!r.reason.includes(real));
    assert.equal(r.calls, 0);
  }
  const undecided = await run('ask', real);
  assert.deepEqual([undecided.code, undecided.calls], [2, 0]);
  assert.match(undecided.reason, /asked about your email/);
  for (const args of [['noreply', hidden], ['noreply', '1+jane_acme@users.noreply.github.com'], ['ask', hidden], ['existing', real], ['ask', real, 'existing'], [undefined, real]]) assert.equal((await run(...args)).code, 0, args.join());
});

test('saved settings are read strictly', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'settings-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  assert.deepEqual(readSettings(home), { platforms: ['codex', 'claude', 'agy'] });
  const folder = join(home, '.config', 'herdr-orchestration');
  mkdirSync(folder, { recursive: true });
  const write = (text) => writeFileSync(join(folder, 'preferences.json'), text);
  write('{"platforms":["codex","claude"],"gitPrivacy":"noreply","other":1}');
  assert.deepEqual(readSettings(home), { platforms: ['codex', 'claude'], gitPrivacy: 'noreply', saved: true });
  write('{"platforms":["codex"]}');
  assert.equal(readSettings(home).gitPrivacy, 'ask');
  for (const bad of ['{', '{}', '{"platforms":[]}', '{"platforms":["codex"],"gitPrivacy":"maybe"}']) { write(bad); assert.throws(() => readSettings(home), /not valid/); }
});

test('bad queues are refused', (t) => {
  const refuse = (options, pattern) => assert.throws(() => loadQueue(join(setup(t, options).root, 'queue.json')), pattern);
  refuse({ queue: { builders: [] } }, /at least one platform/);
  refuse({ queue: { reviewers: ['other'] } }, /unknown platform/);
  refuse({ tasks: [{ id: 'one', after: ['two'] }, { id: 'two' }] }, /listed before/);
  refuse({ tasks: [{ id: '../x' }] }, /lowercase/);
  refuse({ queue: { pauseAt: { codex: 0 } } }, /pauseAt/);
  refuse({ tasks: [{ id: 'one', testsFirst: true }] }, /needs "proof"/);
});

test('git hooks and planted programs never run', async (t) => {
  const s = setup(t, { script: { 'codex-build': [{ files: { 'value.txt': 'good', 'git.exe': 'planted', 'cmd.exe': 'planted' } }], 'claude-review': [{}] } });
  const hook = join(s.repo, '.git/hooks/pre-commit');
  mkdirSync(join(s.repo, '.git/hooks'), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\necho ran > "' + join(s.root, 'ran.txt').replaceAll('\\', '/') + '"\n', { mode: 0o755 });
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.ok(!existsSync(join(s.root, 'ran.txt')));
});

test('stops if the queue branch is checked out', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  s.git('checkout', '-q', '-b', 'autopilot/demo');
  const { code, status } = await s.run();
  assert.equal(code, 2);
  assert.match(status.reason, /checked out/);
  assert.equal(s.calls().length, 0);
});

test('a process left behind by a test cannot undo or hang a passed task', async (t) => {
  const s = setup(t, { queue: { tests: ['node check.cjs', 'node leave.cjs'] }, script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  writeFileSync(join(s.repo, 'leave.cjs'), `const p = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { detached: true, stdio: 'inherit' }); p.unref(); require('node:fs').appendFileSync(${JSON.stringify(join(s.root, 'pids'))}, p.pid + '\\n')`);
  s.git('add', '-A');
  s.git('commit', '-qm', 'leave');
  const { code, status } = await s.run();
  for (const pid of readFileSync(join(s.root, 'pids'), 'utf8').trim().split('\n')) try { process.kill(Number(pid)); } catch { /* already gone */ }
  assert.equal(code, 0, status.reason ?? status.tasks[0].reason);
  assert.equal(s.show('value.txt'), 'good');
});

test('recovers from locks left by a killed Git command', async (t) => {
  const s = setup(t, { script: { 'codex-build': [{ files: { 'value.txt': 'half' }, say: 'BLOCKED: why?' }, GOOD], 'claude-review': [{}] } });
  await s.run();
  s.git('worktree', 'lock', '--reason', 'initializing', join(s.repo, '.orchestration/worktrees/demo_one'));
  writeFileSync(join(s.repo, '.git/worktrees/demo_one/index.lock'), '');
  const { code, status } = await s.run({ retry: 'one' });
  assert.equal(code, 0, status.reason ?? status.tasks[0].reason);
});

test('names cannot collide', async (t) => {
  const s = setup(t, { tasks: [{ id: 'baseline' }], script: { 'codex-build': [{ files: { 'value.txt': 'half' }, say: 'BLOCKED: why?' }] } });
  s.git('branch', 'autopilot/demo-baseline');
  await s.run();
  await s.run();
  assert.equal(readFileSync(join(s.repo, '.orchestration/worktrees/demo_baseline/value.txt'), 'utf8'), 'half');
  assert.ok(s.git('branch', '--list', 'autopilot/demo-baseline'));
});

test('a run paused before review resumes there without building again', async (t) => {
  let claude = 90;
  const s = setup(t, {
    usage: (h, clock) => [{ name: 'seven_day', used: h === 'claude' ? claude : 10, resetsAt: clock.t + 5 * 86_400_000 }],
    queue: { reviewers: ['claude'] }, script: { 'codex-build': [GOOD, { files: { 'value.txt': 'better' } }], 'claude-review': [{ blockers: ['F1'] }, {}] },
  });
  assert.equal((await s.run()).code, 3);
  assert.equal((await s.run()).code, 3);
  assert.equal(s.calls().length, 1);
  claude = 10;
  const { code, status } = await s.run();
  assert.equal(code, 0, status.tasks[0].reason);
  assert.deepEqual(s.calls().map((c) => c.edit), [true, false, true, false]);
  assert.equal(s.show('value.txt'), 'better');
});

test('a crash after the branch moved still counts as passed', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
  await s.run();
  const file = join(s.repo, '.orchestration/autopilot/demo/status.json');
  const status = JSON.parse(readFileSync(file, 'utf8'));
  status.tasks[0].status = 'running';
  writeFileSync(file, JSON.stringify(status));
  assert.equal((await s.run()).code, 0);
  assert.equal(s.calls().length, 2);
});

test('ignored files cannot help the tests pass', async (t) => {
  const s = setup(t, { queue: { tests: ['node check.cjs', 'node needs.cjs'], maxTestFixes: 0 }, script: { 'codex-build': [{ files: { 'value.txt': 'good', 'secret.log': 'x' } }] } });
  writeFileSync(join(s.repo, '.gitignore'), '*.log\n');
  writeFileSync(join(s.repo, 'needs.cjs'), `const fs = require('node:fs'); process.exit(fs.readFileSync('value.txt', 'utf8') === 'good' && !fs.existsSync('secret.log') ? 1 : 0)`);
  s.git('add', '-A');
  s.git('commit', '-qm', 'needs');
  assert.equal((await s.run()).status.tasks[0].kind, 'quality');
});

test('links out of the worktree never expose or delete outside files', async (t) => {
  const s = setup(t, { script: {} });
  const outside = join(s.root, 'outside');
  mkdirSync(outside);
  for (const f of ['keep.log', 'private.txt']) writeFileSync(join(outside, f), 'mine');
  writeFileSync(join(s.repo, '.gitignore'), '*.log\n');
  s.git('add', '-A');
  s.git('commit', '-qm', 'ignore');
  for (const link of ['linkdir', '.autopilot-tmp']) {
    s.script('codex-build', [{ files: { 'value.txt': 'good' }, links: { [link]: outside } }]);
    const { status } = await s.run({ retry: 'one' });
    assert.equal(status.tasks[0].status, 'parked');
    assert.match(status.tasks[0].reason, /links to places outside/);
  }
  s.script('codex-build', [GOOD]);
  s.script('claude-review', [{}]);
  assert.equal((await s.run({ retry: 'one' })).code, 0);
  assert.deepEqual(readdirSync(outside).sort(), ['keep.log', 'private.txt']);
  for (const b of s.git('branch', '--list', '*_old_*', '--format=%(refname:short)').split('\n')) assert.doesNotMatch(s.git('ls-tree', '-r', '--name-only', b), /private|linkdir/);
});

test('Git never writes or copies through links made by tests or setup', async (t) => {
  // While running on the old code, the changed test swaps src for a link to the user's own src.
  const s = setup(t, { queue: { proof: [{ match: '\\.test\\.cjs$', run: 'node {files}' }] }, script: {} });
  mkdirSync(join(s.repo, 'src'));
  writeFileSync(join(s.repo, 'src/a.txt'), 'user');
  s.git('add', '-A');
  s.git('commit', '-qm', 'src');
  const swap = `const fs = require('node:fs'); if (fs.readFileSync('value.txt', 'utf8') !== 'old') process.exit(0);
fs.rmSync('src', { recursive: true }); fs.symlinkSync(${JSON.stringify(join(s.repo, 'src'))}, 'src', 'junction'); process.exit(1)`;
  s.script('codex-build', [{ files: { 'value.txt': 'good', 'src/a.txt': 'builder', 'a.test.cjs': swap } }]);
  s.script('claude-review', [{}]);
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason ?? status.tasks[0].reason);
  assert.equal(readFileSync(join(s.repo, 'src/a.txt'), 'utf8'), 'user');
  assert.equal(s.show('src/a.txt'), 'builder');

  for (const [ignore, expected] of [['', 2], ['linkdir\n', 0]]) {
    const b = setup(t, { queue: { setup: 'node make.cjs' }, script: { 'codex-build': [GOOD], 'claude-review': [{}] } });
    mkdirSync(join(b.root, 'outside'));
    writeFileSync(join(b.root, 'outside/private.txt'), 'mine');
    writeFileSync(join(b.repo, 'make.cjs'), `require('node:fs').symlinkSync(${JSON.stringify(join(b.root, 'outside'))}, 'linkdir', 'junction')`);
    writeFileSync(join(b.repo, '.gitignore'), ignore);
    b.git('add', '-A');
    b.git('commit', '-qm', 'setup');
    const r = await b.run();
    assert.equal(r.code, expected, r.status.reason ?? r.status.tasks[0].reason);
    if (expected) assert.match(r.status.reason, /not ignored by Git: linkdir/);
    assert.doesNotMatch(b.git('ls-tree', '-r', '--name-only', 'autopilot/demo'), /private/);
    assert.equal(readFileSync(join(b.root, 'outside/private.txt'), 'utf8'), 'mine');
  }
});

test('ignored files added to an existing ignored folder are removed too', async (t) => {
  const s = setup(t, { queue: { setup: 'node make.cjs', tests: ['node check.cjs', 'node needs.cjs'] }, script: { 'codex-build': [{ files: { 'value.txt': 'good', 'cache/planted.txt': 'x' } }], 'claude-review': [{}] } });
  writeFileSync(join(s.repo, '.gitignore'), 'cache/\n');
  writeFileSync(join(s.repo, 'make.cjs'), `const fs = require('node:fs'); fs.mkdirSync('cache'); fs.writeFileSync('cache/a.txt', 'x')`);
  writeFileSync(join(s.repo, 'needs.cjs'), `const fs = require('node:fs'); process.exit(fs.existsSync('cache/a.txt') && !fs.existsSync('cache/planted.txt') ? 0 : 1)`);
  s.git('add', '-A');
  s.git('commit', '-qm', 'cache');
  const { code, status } = await s.run();
  assert.equal(code, 0, status.reason ?? status.tasks[0].reason);
});

test('a review that asks for changes without saying which is not accepted', async (t) => {
  const s = setup(t, { script: { 'codex-build': [GOOD], 'claude-review': [{ blockers: [] }, { blockers: [] }] } });
  const { status } = await s.run();
  assert.equal(status.tasks[0].status, 'parked');
  assert.match(status.tasks[0].reason, /no readable verdict/);
});

test('usage readers', () => {
  assert.deepEqual(codexWindows({ rateLimits: { primary: { usedPercent: 15, windowDurationMins: 300, resetsAt: 2 }, secondary: null } }), [{ name: 'five_hour', used: 15, resetsAt: 2000 }]);
  assert.equal(codexWindows({ ordinaryUsageAllowed: false, rateLimits: {} })[0].used, 100);
  assert.equal(codexWindows(undefined), null);
  const line = JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.34, resetsAt: 2, status: 'allowed' } } } });
  assert.deepEqual(claudeWindows(`noise\n${line}\n`), [{ name: 'five_hour', used: 34, resetsAt: 2000 }]);
  assert.equal(claudeWindows('noise'), null);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, now = Date.parse('Dec 31, 2026 11:00 pm');
  assert.deepEqual(claudeText(`Hello\n\nCurrent session: 8% used · 2h of 5h · resets Jan 1, 1:10am (${zone})\nCurrent week (all models): 16% used · resets Jan 2, 2027, 9am (${zone})\nCurrent week (Opus): 3% used\n\n  64%  Start fresh`, now), [
    { name: 'five_hour', used: 8, resetsAt: Date.parse('Jan 1, 2027 1:10 am') }, { name: 'seven_day', used: 16, resetsAt: Date.parse('Jan 2, 2027 9:00 am') }, { name: 'Weekly, Opus', used: 3, resetsAt: null }]);
  assert.equal(claudeText('Current session: 8% used · resets Dec 31, 1pm (Mars/Base)', now)[0].resetsAt, null, 'another time zone is not guessed');
  assert.equal(claudeText('It looks like you meant to run /usage'), null);
  assert.deepEqual(agyWindows('Gemini Models\tWeekly Limit Remaining\t91%\t2026-12-31T21:26:34Z\n'), [{ name: 'Gemini Models Weekly', used: 9, resetsAt: Date.parse('2026-12-31T21:26:34Z') }]);
  assert.equal(agyWindows('Please log in'), null);
});
});
