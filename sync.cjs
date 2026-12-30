'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash, randomUUID } = require('node:crypto');
const prefs = require('./.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
const allClients = [
  ['Codex', '.agents/skills'],
  ['Claude Code', '.claude/skills'],
  ['Antigravity', '.gemini/config/skills']
];
const skills = ['herdr', 'cletus-orchestration-heavy', 'agent-setup', 'herdr-core', 'herdr-app', 'agent-designer', 'agent-builder', 'agent-reviewer', 'agent-tester', 'agent-learner', 'agent-release', 'cletus-orchestration-efficient'];
// Earlier names. Only copies that this installer made are moved to the backups.
const retired = { autopilot: 'cletus-orchestration-efficient', orchestration: 'cletus-orchestration-heavy', 'agent-readiness': 'agent-setup' };
const stat = file => fs.lstatSync(file, { throwIfNoEntry: false });

function checkPath(dir) {
  for (let p = dir; p !== path.dirname(p); p = path.dirname(p)) {
    const entry = stat(p);
    if (entry && !entry.isDirectory()) throw Error('Expected a directory without links: ' + p);
  }
}

// Hash relative paths and file contents, including extra local files.
function fingerprint(dir) {
  checkPath(dir);
  if (!stat(dir)) return null;
  const hash = createHash('sha256');
  function walk(current) {
    for (const name of fs.readdirSync(current).sort()) {
      const file = path.join(current, name);
      const entry = fs.lstatSync(file);
      hash.update(JSON.stringify([name, entry.isDirectory() ? 'dir' : entry.size]));
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) hash.update(fs.readFileSync(file));
      else throw Error('Refusing link or special file: ' + file);
    }
    hash.update(']');
  }
  walk(dir);
  return hash.digest('hex');
}

// The desktop app starts runs from a remembered script path, which moves with its skill.
function moveRunner(state, gone) {
  const file = path.join(state, 'autopilot-runner.json');
  try {
    const runner = JSON.parse(fs.readFileSync(file, 'utf8'));
    const old = gone.find(c => !path.relative(c.to, runner.script).startsWith('..') && !path.isAbsolute(path.relative(c.to, runner.script)));
    if (!old) return;
    runner.script = path.join(path.dirname(old.to), retired[old.name], path.relative(old.to, runner.script));
    fs.writeFileSync(file, JSON.stringify(runner, null, 2) + '\n');
  } catch { /* the next run records it again */ }
}

function sync({home = os.homedir(), repo = __dirname, check = false,
               replace = false, installOnly = false, log = console.log} = {}) {
  const chosen = prefs.read(home).platforms;
  const clients = allClients.filter((_,i)=>chosen.includes(prefs.hosts[i]));
  const state = path.join(home, '.cache', 'herdr-orchestration');
  const manifest = path.join(state, 'installed.json');
  const lock = path.join(state, 'sync.lock');
  checkPath(state);
  if (!check) {
    fs.mkdirSync(state, { recursive: true });
    checkPath(path.join(state, 'backups'));
    fs.mkdirSync(lock);
  }
  try {
    if (stat(manifest) && !stat(manifest).isFile()) throw Error('Invalid manifest: ' + manifest);
    const raw = stat(manifest) ? fs.readFileSync(manifest, 'utf8') : '';
    const previous = raw ? JSON.parse(raw) : {};
    // Legacy baselines were shared across the three clients. Preserve inactive copies.
    const next = {version:2,clients:{}};
    for(const [,root] of allClients)
      next.clients[root] = previous.version===2 ? {...previous.clients[root]} : {...previous};
    const destinations = [];
    const changes = [];
    for (const name of skills) {
      const from = path.join(repo, '.agents', 'skills', name);
      const desired = fingerprint(from);
      const main = path.join(from, 'SKILL.md');
      if (!desired || !stat(main)?.isFile() ||
          !fs.readFileSync(main, 'utf8').replaceAll('\r', '').startsWith('---\nname: ' + name + '\n')) {
        throw Error('Missing or invalid source: ' + main);
      }

      for (const [client, root] of clients) {
        const baseline = next.clients[root][name];
        next.clients[root][name] = desired;
        const to = path.join(home, root, name);
        if (path.resolve(to) === path.resolve(from)) throw Error('Run sync from a separate repository checkout.');
        destinations.push({to, desired});
        const current = fingerprint(to);
        const status = current === desired ? 'current' : !current ? 'install' :
          current === baseline ? 'update' : 'local differences';
        log(client + ' / ' + name + ': ' + status);
        if (current !== desired) changes.push({from, to, root, name, current, desired, status});
      }
    }
    for (const name of Object.keys(retired)) {
      for (const [client, root] of clients) {
        const baseline = next.clients[root][name];
        if (!baseline) continue;
        delete next.clients[root][name];
        const to = path.join(home, root, name);
        const current = fingerprint(to);
        if (!current) continue;
        const status = current === baseline ? 'retire, now ' + retired[name] : 'local differences';
        log(client + ' / ' + name + ': ' + status);
        changes.push({to, root, name, current, desired:null, status, retire:true});
      }
    }
    if (check) return changes.length;
    if (changes.some(c => c.current && (installOnly || (!replace && c.status === 'local differences')))) {
      if (!changes.some(c => c.status === 'local differences')) {
        throw Error('No skills changed. An earlier version is installed. Update it with node sync.cjs, which keeps backups.');
      }
      throw Error('No skills changed. Compare existing copies first. Use node sync.cjs --replace-local to back up and replace local differences.');
    }
    const data = JSON.stringify(next, null, 2) + '\n';
    if (!changes.length && raw === data) return 0;

    const run = path.join(state, 'backups', new Date().toISOString().replace(/:/g, '-') + '-' + randomUUID());
    const staged = path.join(lock, 'installed.json');
    fs.writeFileSync(staged, data, {flag:'wx'});
    const applied = [];
    try {
      // Some sandboxes allow moving an old folder out but block its replacement.
      // Test the same inbound move into each parent before touching any skill.
      const parents = new Set(changes.map(c => path.dirname(c.to)));
      for (const parent of parents) {
        fs.mkdirSync(parent, {recursive:true});
        const name = '.sync-check-' + randomUUID();
        const probe = path.join(lock,name);
        const destination = path.join(parent,name);
        fs.mkdirSync(probe);
        fs.renameSync(probe,destination);
        fs.rmdirSync(destination);
      }
      // Stage and verify every replacement before moving any existing installation.
      for (const c of changes) {
        c.stage = path.join(lock, c.root, c.name);
        c.backup = path.join(run, c.root, c.name);
        if (c.current) fs.mkdirSync(path.dirname(c.backup), {recursive:true});
        if (c.retire) continue;
        fs.cpSync(c.from, c.stage, {recursive:true, errorOnExist:true, force:false});
        if (fingerprint(c.stage) !== c.desired) throw Error('Source changed: ' + c.from);
      }
      for (const c of changes) {
        if (fingerprint(c.to) !== c.current) throw Error('Destination changed: ' + c.to);
        if (c.current) fs.renameSync(c.to, c.backup);
        applied.push(c);
        if (c.retire) continue;
        fs.renameSync(c.stage, c.to);
        c.installed = true;
      }
      for (const {to, desired} of destinations) {
        if (fingerprint(to) !== desired) throw Error('Verification failed: ' + to);
      }
      fs.renameSync(staged, manifest);
    } catch (error) {
      const failures = [];
      for (const c of applied.reverse()) {
        try {
          if (c.installed) {
            if (fingerprint(c.to) !== c.desired) throw Error('Concurrent edit: ' + c.to);
            fs.renameSync(c.to, c.stage);
          }
          if (c.current) fs.renameSync(c.backup, c.to);
        } catch (e) { failures.push(e.message); }
      }
      if (failures.length) throw Error(error.message + '\nRecovery needed. Backups: ' + run + '\n' + failures.join('\n'));
      throw error;
    }
    if (changes.some(c => c.current)) log('Previous copies: ' + run);
    moveRunner(state, changes.filter(c => c.retire));
    log('Verified '+skills.length+' skills across '+clients.length+' selected clients.');
    return 0;
  } finally {
    if (!check) fs.rmSync(lock, {recursive:true, force:true});
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const usage = 'Usage: node sync.cjs [--check | --replace-local | --help]';
  if (args.length > 1 || (args.length && !['--check','--replace-local','--help'].includes(args[0]))) {
    console.error(usage);
    process.exitCode = 2;
  } else if (args[0] === '--help') {
    console.log(usage + '\nDefault: install missing skills and update unmodified copies.\n--check: preview only (exit 1 for differences).\n--replace-local: back up and replace differing copies, including local edits.');
  } else {
    try {
      process.exitCode = sync({check:args[0] === '--check', replace:args[0] === '--replace-local'}) ? 1 : 0;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 2;
    }
  }
}
module.exports = sync;
