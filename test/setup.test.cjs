'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

function envForTest(t) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'new workstation '));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const env = {...process.env, HOME:home, USERPROFILE:home, HC_TERMINAL_ID:'', HERDR_ENV:''};
  const run = (...args) => spawnSync(process.execPath,args,{cwd:path.join(__dirname,'..'),env,input:args.includes('--install')?'codex,claude,agy\n\n\n\n':'',encoding:'utf8'});
  assert.equal(run('-p','require("os").homedir()').stdout.trim(),home);
  return {home,run};
}

test('preview, fresh install and re-run from a home with spaces',t=>{
  const {home,run} = envForTest(t);
  const preview=run('setup.cjs');
  assert.equal(preview.status,0);
  for(const host of ['codex','claude','agy']){
    assert.ok(preview.stdout.includes('node setup.cjs --check-client '+host));
  }
  assert.equal(run('setup.cjs','--bad-option').status,2);
  assert.deepEqual(fs.readdirSync(home),[]);
  for(let n=0;n<2;n++) {
    const result=run('setup.cjs','--install');
    assert.equal(result.status,0,result.stderr);
    assert.equal(run('sync.cjs','--check').status,0);
  }
  for(const folder of ['.agents/skills','.claude/skills','.gemini/config/skills']) {
    const host=folder.startsWith('.agents')?'codex':folder.startsWith('.claude')?'claude':'agy';
    const check=run(path.join(home,folder,'agent-setup/scripts/client.cjs'),host);
    assert.equal(check.status,0,check.stderr);
    assert.equal(JSON.parse(check.stdout).profile,'SELECTED');
    for(const name of ['herdr', 'cletus-orchestration-heavy', 'agent-setup', 'herdr-core', 'herdr-app', 'agent-designer', 'agent-builder', 'agent-reviewer', 'agent-tester', 'agent-learner', 'agent-release', 'cletus-orchestration-efficient']) {
      assert(fs.existsSync(path.join(home,folder,name,'SKILL.md')));
    }
  }
  const target=path.join(home,'.claude/skills/agent-setup/SKILL.md');
  fs.writeFileSync(target,'custom');
  assert.equal(run('setup.cjs','--install').status,2);
  assert.equal(fs.readFileSync(target,'utf8'),'custom');
});

test('an agent can save the recommended settings once, without questions',t=>{
  const {home,run}=envForTest(t);
  const prefs=require('../.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
  assert.equal(run('configure.cjs','--recommended').status,2);
  assert.equal(run('configure.cjs','--recommended','codex,claude','maybe').status,2);
  assert.equal(run('configure.cjs','--recommended','codex,other','ask').status,2);
  assert.deepEqual(fs.readdirSync(home),[]);
  const r=run('configure.cjs','--recommended','codex,claude','noreply');
  assert.equal(r.status,0,r.stderr);
  const saved=prefs.read(home);
  assert.deepEqual([saved.platforms,saved.gitPrivacy,saved.maxWorkers],[['codex','claude'],'noreply',prefs.defaults.maxWorkers]);
  const again=run('configure.cjs','--recommended','agy','ask');
  assert.equal(again.status,2);
  assert.match(again.stderr,/nothing was changed/);
  assert.deepEqual(prefs.read(home),saved);
  const install=spawnSync(process.execPath,['setup.cjs','--install'],{cwd:path.join(__dirname,'..'),input:'',encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}});
  assert.equal(install.status,0,install.stderr);
  assert(!fs.existsSync(path.join(home,'.gemini')));
});

test('setup sorts what is missing by flow and spots npm wrappers',t=>{
  const {home}=envForTest(t);
  const bin=path.join(home,'bin');
  fs.mkdirSync(bin);
  const win=process.platform==='win32';
  const put=(name,ext='')=>fs.writeFileSync(path.join(bin,name+ext),'',{mode:0o755});
  const preview=()=>spawnSync(process.execPath,['setup.cjs'],{cwd:path.join(__dirname,'..'),encoding:'utf8',
    env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toUpperCase()!=='PATH')),PATH:bin,HOME:home,USERPROFILE:home}}).stdout;
  const lineOf=(text,start)=>text.split('\n').find(l=>l.startsWith(start))||'';
  let out=preview();
  assert.match(lineOf(out,'Efficient:'),/Git; an AI tool: Codex or Claude Code or Antigravity; the Codex CLI/);
  assert.doesNotMatch(lineOf(out,'Efficient:'),/Herdr|GitHub/);
  assert.match(lineOf(out,'Heavy:'),/Herdr, from https:\/\/herdr\.dev/);
  assert.match(lineOf(out,'Optional, not found:'),/GitHub CLI/);
  for(const n of ['git','claude','hc']) put(n,win?'.exe':'');
  put('codex',win?'.cmd':'');
  out=preview();
  assert.match(lineOf(out,'Heavy:'),/were found/);
  assert.match(lineOf(out,'Efficient:'),win?/still needs the Codex CLI/:/were found/);
  assert.match(out,win?/AI tools that can work: Claude Code\. With a second/:/AI tools that can work: Codex, Claude Code/);
  if(win) assert.match(out,/Codex was found only as a script wrapper/);
  put('codex',win?'.exe':'');
  assert.match(lineOf(preview(),'Efficient:'),/were found/);
});

test('setup restricts the diagnostic checklist to selected clients',t=>{
  const {home,run}=envForTest(t);
  const prefs=require('../.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
  prefs.save({...prefs.defaults,platforms:['claude'],codeReview:'independent'},home);
  const preview=run('setup.cjs');
  assert.equal(preview.status,0,preview.stderr);
  assert.match(preview.stdout,/--check-client claude/);
  assert.doesNotMatch(preview.stdout,/--check-client (codex|agy)/);
});

test('Codex-only installer includes the helper and does not install other clients',t=>{
  const {home,run}=envForTest(t);
  assert.equal(run('install-codex.cjs').status,0);
  assert(!fs.existsSync(path.join(home,'.claude')));
  assert(!fs.existsSync(path.join(home,'.gemini')));
  const script=path.join(home,'.agents/skills/agent-setup/scripts/probe.cjs');
  const result=run(script);
  assert.equal(result.status,0,result.stderr);
  const report=JSON.parse(result.stdout);
  assert.equal(report.fileExecution,'PASS');
  assert.equal(report.localGit,report.tools.git?'PASS':'UNTESTED');
});

test('older two-skill installation upgrades without replacing unrelated data',t=>{
  const {home,run}=envForTest(t);
  const old=path.join(home,'previous');
  fs.mkdirSync(old);
  fs.copyFileSync(path.join(__dirname,'../sync.cjs'),path.join(old,'sync.cjs'));
  fs.cpSync(path.join(__dirname,'../.agents'),path.join(old,'.agents'),{recursive:true});
  const previous=path.join(old,'sync.cjs');
  fs.writeFileSync(previous,fs.readFileSync(previous,'utf8').replace(/^const skills = .*;$/m,
    "const skills = ['herdr', 'cletus-orchestration-heavy'];"));
  fs.appendFileSync(path.join(old,'.agents/skills/cletus-orchestration-heavy/SKILL.md'),'\nEarlier edition');
  assert.equal(run(previous).status,0);
  fs.writeFileSync(path.join(home,'.claude/skills/unrelated.txt'),'preserve');
  const preview=run('sync.cjs','--check');
  assert.equal(preview.status,1);
  assert.equal(preview.stdout.split(': install').length-1,30);
  assert.equal(run('sync.cjs').status,0);
  assert.equal(run('sync.cjs','--check').status,0);
  assert.equal(fs.readFileSync(path.join(home,'.claude/skills/unrelated.txt'),'utf8'),'preserve');
});
