'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync,execFile}=require('node:child_process');
const base=path.resolve(__dirname,'../.agents/skills/cletus-orchestration-heavy');
const script=path.join(base,'scripts/instructions.cjs');
const names=['AGENTS.md','CLAUDE.md','GEMINI.md'];
function fixture(t){
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'project guide ')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return {root,run:(...args)=>spawnSync(process.execPath,[script,root,...args],{cwd:root,encoding:'utf8'})};
}
test('preview shows content without creating files and invalid selections fail before writes',t=>{
  const {root,run}=fixture(t);
  const {preview,results}=JSON.parse(run().stdout);
  assert.match(preview,/read-only/);
  assert.match(preview,/missing or stale/);
  assert.deepEqual(results.map(r=>r.name),names);
  for(const args of [['--create'],['--create','AGENTS.md','../CLAUDE.md'],['--create','agents.md'],
    ['--create','CLAUDE.md','CLAUDE.md'],['--force']]) assert.equal(run(...args).status,2);
  assert.equal(spawnSync(process.execPath,[script,path.dirname(root),'--create','AGENTS.md'],{cwd:root}).status,2);
  assert.deepEqual(fs.readdirSync(root),[]);
});
test('only requested missing instructions are added, preserving case variants and links',t=>{
  const {root,run}=fixture(t);
  fs.writeFileSync(path.join(root,'agents.md'),'local');
  fs.symlinkSync(root,path.join(root,'CLAUDE.md'),process.platform==='win32'?'junction':'dir');
  assert.deepEqual(JSON.parse(run().stdout).results.map(r=>r.status),['preserved','preserved','available']);
  const statuses=()=>JSON.parse(run('--create',...names).stdout).results.map(r=>r.status);
  assert.deepEqual(statuses(),['preserved','preserved','created']);
  assert.deepEqual(statuses(),['preserved','preserved','preserved']);
  assert.equal(fs.readFileSync(path.join(root,'agents.md'),'utf8'),'local');
  assert.ok(fs.lstatSync(path.join(root,'CLAUDE.md')).isSymbolicLink());
  assert.deepEqual(fs.readFileSync(path.join(root,'GEMINI.md')),fs.readFileSync(path.join(base,'references/project-template.md')));
  assert.equal(fs.readdirSync(root).length,3);
});
test('competing requests create a single selected file exactly once',async t=>{
  const {root}=fixture(t);
  const create=()=>require('node:util').promisify(execFile)(process.execPath,
    [script,root,'--create','AGENTS.md'],{cwd:root}).then(r=>JSON.parse(r.stdout).results[0].status);
  assert.deepEqual((await Promise.all([create(),create()])).sort(),['created','preserved']);
  assert.deepEqual(fs.readdirSync(root),['AGENTS.md']);
});

test('skill files never send an agent to a skill under its earlier name',()=>{
  const root=path.resolve(__dirname,'../.agents/skills');
  const stale=fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.md')).filter(f=>
    /`(orchestration|autopilot)`|\b[Uu]se (orchestration|autopilot)\b|(?<![-\w])(orchestration|autopilot) skill\b/.test(fs.readFileSync(path.join(root,f),'utf8')));
  assert.deepEqual(stale,[]);
});
