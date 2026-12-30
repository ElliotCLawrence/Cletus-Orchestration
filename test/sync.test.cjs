const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const sync = require('../sync.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'skill sync '));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const home = path.join(root, 'home');
  const repo = path.join(root, 'source');
  const source = path.join(repo, '.agents/skills');
  const targets = ['.agents/skills','.claude/skills','.gemini/config/skills'].map(p => path.join(home,p));
  const state = path.join(home, '.cache/herdr-orchestration');
  fs.cpSync(path.join(__dirname,'../.agents/skills'),source,{recursive:true});
  return {home, source, targets, state, run: opts=>sync({home,repo,log:()=>{},...opts})};
}

test('preview is read-only, fresh install is repeatable, and unrelated skills survive', t=>{
  const {home,run,targets} = fixture(t);
  assert.equal(run({check:true}),36);
  assert(!fs.existsSync(home));
  run();
  fs.writeFileSync(path.join(targets[1],'unrelated'),'preserve');
  run();
  assert.equal(run({check:true}),0);
  assert.equal(fs.readFileSync(path.join(targets[1],'unrelated'),'utf8'),'preserve');
});

test('repository additions, edits and removals propagate, with backups', t=>{
  const {source,run,targets,state,home} = fixture(t);
  run();
  const folder = 'cletus-orchestration-heavy/references';
  fs.writeFileSync(path.join(source,folder,'new.md'),'new');
  fs.appendFileSync(path.join(source,folder,'roles.md'),'updated');
  fs.unlinkSync(path.join(source,folder,'design.md'));
  assert.equal(run({check:true}),3);
  run();
  assert.equal(run({check:true}),0);
  const backups = path.join(state,'backups');
  const backup = path.join(backups,fs.readdirSync(backups)[0]);
  for(const target of targets) {
    assert(!fs.existsSync(path.join(target,folder,'design.md')));
    assert.equal(fs.readFileSync(path.join(target,folder,'new.md'),'utf8'),'new');
    assert(fs.readFileSync(path.join(target,folder,'roles.md'),'utf8').endsWith('updated'));
    assert(fs.existsSync(path.join(backup,path.relative(home,target),folder,'design.md')));
  }
});

test('one local edit blocks every update until explicitly backed up and replaced', t=>{
  const {run,source,targets,state} = fixture(t);
  run();
  const extra = path.join(targets[2],'herdr','mine.md');
  fs.writeFileSync(extra,'private edit');
  fs.appendFileSync(path.join(source,'herdr/SKILL.md'),'revision');
  assert.throws(()=>run(),/No skills changed/);
  assert.equal(run({check:true}),3);
  assert.equal(fs.readFileSync(extra,'utf8'),'private edit');
  run({replace:true});
  assert.equal(run({check:true}),0);
  const backups = path.join(state,'backups');
  assert.equal(fs.readFileSync(path.join(backups,fs.readdirSync(backups)[0],'.gemini/config/skills/herdr/mine.md'),'utf8'),'private edit');
});

test('install-only preserves older versions and sync refuses untracked differences', t=>{
  const {source,run,state} = fixture(t);
  run({installOnly:true});
  fs.appendFileSync(path.join(source,'cletus-orchestration-heavy/SKILL.md'),'revision');
  assert.throws(()=>run({installOnly:true}),/An earlier version is installed/);
  fs.unlinkSync(path.join(state,'installed.json'));
  assert.throws(()=>run(),/No skills changed/);
  assert.equal(run({check:true}),3);
});

test('a denied inbound move stops before any original is moved', t=>{
  const {run,source,targets} = fixture(t);
  run();
  fs.appendFileSync(path.join(source,'cletus-orchestration-heavy/SKILL.md'),'updated');
  const rename = fs.renameSync;
  let originalsMoved = 0;
  fs.renameSync = (a,b)=>{
    if (targets.includes(path.dirname(a))) originalsMoved++;
    if (path.dirname(b)===targets[2]) throw Error('inbound move denied');
    return rename(a,b);
  };
  try { assert.throws(()=>run(),/inbound move denied/); }
  finally { fs.renameSync=rename; }
  assert.equal(originalsMoved,0);
  assert.equal(run({check:true}),3);
});

test('a failed move rolls all clients back to their previous versions', t=>{
  const {run,source,targets} = fixture(t);
  run();
  const names = fs.readdirSync(source);
  const before = new Map();
  for(const name of names) {
    const file = path.join(source,name,'SKILL.md');
    before.set(name,fs.readFileSync(file));
    fs.appendFileSync(file,'changed');
  }
  assert.equal(run({check:true}),36);
  const rename = fs.renameSync;
  let fail = true;
  fs.renameSync = (a,b)=>{
    if (fail && b===path.join(targets[2],'agent-release')) {
      fail=false;
      throw Error('simulated busy folder');
    }
    return rename(a,b);
  };
  try { assert.throws(()=>run(),/busy folder/); }
  finally { fs.renameSync=rename; }
  for(const target of targets) for(const name of names) {
    assert.deepEqual(fs.readFileSync(path.join(target,name,'SKILL.md')),before.get(name));
  }
  run();
  assert.equal(run({check:true}),0);
});

test('skills under their earlier names are retired with a backup, unless edited or not ours', t=>{
  const {home,run,targets,state,source} = fixture(t);
  run();
  const manifest = path.join(state,'installed.json');
  const old = path.join(targets[1],'autopilot'), theirs = path.join(targets[0],'orchestration');
  const now = path.join(targets[1],'cletus-orchestration-efficient');
  // As an earlier version left it: the old name, installed and recorded.
  fs.renameSync(now,old);
  const data = JSON.parse(fs.readFileSync(manifest));
  data.clients['.claude/skills'].autopilot = data.clients['.claude/skills']['cletus-orchestration-efficient'];
  delete data.clients['.claude/skills']['cletus-orchestration-efficient'];
  fs.writeFileSync(manifest,JSON.stringify(data));
  fs.mkdirSync(theirs);
  fs.writeFileSync(path.join(theirs,'SKILL.md'),'someone else made this');
  const runner = path.join(state,'autopilot-runner.json');
  fs.writeFileSync(runner,JSON.stringify({node:'node',script:path.join(old,'scripts','run.mjs')}));
  fs.writeFileSync(path.join(old,'mine.md'),'private edit');
  assert.throws(()=>run(),/No skills changed/);
  assert(fs.existsSync(path.join(old,'mine.md')) && !fs.existsSync(now));
  fs.unlinkSync(path.join(old,'mine.md'));
  assert.equal(run({check:true}),2);
  assert(fs.existsSync(old));
  run();
  assert.equal(run({check:true}),0);
  assert(!fs.existsSync(old) && fs.existsSync(path.join(now,'SKILL.md')));
  const backups = path.join(state,'backups');
  assert(fs.readdirSync(backups).some(d=>fs.existsSync(path.join(backups,d,'.claude/skills/autopilot/SKILL.md'))));
  assert.equal(JSON.parse(fs.readFileSync(runner)).script,path.join(now,'scripts','run.mjs'));
  assert.equal(fs.readFileSync(path.join(theirs,'SKILL.md'),'utf8'),'someone else made this');
});

test('missing source, links and concurrent runs fail safely', t=>{
  const {run,source,state,targets} = fixture(t);
  run();
  fs.mkdirSync(path.join(state,'sync.lock'));
  assert.throws(()=>run(),/EEXIST/);
  fs.rmdirSync(path.join(state,'sync.lock'));
  fs.symlinkSync(source,path.join(targets[1],'herdr','alias'),'junction');
  assert.throws(()=>run({replace:true}),/link or special/);
  fs.unlinkSync(path.join(source,'herdr/SKILL.md'));
  assert.throws(()=>run(),/invalid source/);
});

test('legacy baselines survive partial updates and protect edits on reactivation',t=>{
  const {home,source,targets,state,run}=fixture(t);
  const p=require('../.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
  run();
  const f=path.join(state,'installed.json');
  fs.writeFileSync(f,JSON.stringify(JSON.parse(fs.readFileSync(f)).clients['.agents/skills']));
  p.save({...p.defaults,platforms:['agy'],codeReview:'independent'},home);
  fs.appendFileSync(path.join(source,'agent-builder/SKILL.md'),'update');
  assert.equal(run({check:true}),1);
  run();
  p.save(p.defaults,home);
  assert.equal(run({check:true}),2);
  const edited=path.join(targets[0],'agent-builder/SKILL.md');
  fs.appendFileSync(edited,'personal');
  assert.throws(()=>run());
  assert.ok(fs.readFileSync(edited,'utf8').endsWith('personal'));
});
