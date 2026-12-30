// Install packaged skills for the current user. Requires Node.js 18+.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const source = path.join(__dirname, '.agents', 'skills');
const target = path.join(os.homedir(), '.agents', 'skills');
const names = ['herdr', 'cletus-orchestration-heavy', 'agent-readiness', 'agent-setup', 'herdr-core', 'herdr-app', 'agent-designer', 'agent-builder', 'agent-reviewer', 'agent-tester', 'agent-learner', 'agent-release', 'cletus-orchestration-efficient'];

function files(dir, relative = '') {
  return fs.readdirSync(path.join(dir, relative), {withFileTypes: true}).flatMap(entry => {
    const name = path.join(relative, entry.name);
    if (entry.isDirectory()) return files(dir, name);
    if (entry.isFile()) return [name];
    throw Error('Unexpected link or special file: ' + name);
  }).sort();
}

function install(root) {
  const pending = [];
  for (const name of names) {
    const from = path.join(source, name);
    const to = path.join(root, name);
    const entries = files(from);
    if (!entries.includes('SKILL.md')) throw Error('Incomplete skill: ' + name);
    if (fs.existsSync(to)) {
      if (JSON.stringify(entries) !== JSON.stringify(files(to)) ||
          entries.some(f => !fs.readFileSync(path.join(from, f)).equals(fs.readFileSync(path.join(to, f))))) {
        throw Error('Existing skill differs. Left unchanged: ' + to);
      }
      console.log('Already installed:', to);
    } else pending.push({from, to, entries});
  }
  if (!pending.length) return;
  fs.mkdirSync(root, {recursive:true});
  for (const {from, to, entries} of pending) {
    fs.mkdirSync(to);
    for (const file of entries) {
      const dest = path.join(to, file);
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      const data = fs.readFileSync(path.join(from, file));
      fs.writeFileSync(dest, data, {flag:'wx'});
      if (!fs.readFileSync(dest).equals(data)) throw Error('Verification failed: ' + dest);
    }
    console.log('Verified:', to);
  }
}

if (require.main === module) install(target);
module.exports = install;
