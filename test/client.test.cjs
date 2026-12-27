'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {report}=require('../.agents/skills/agent-readiness/scripts/client.cjs');
const {locate}=require('../.agents/skills/agent-readiness/scripts/probe.cjs');

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'client check '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return {root,env:{},read:()=>({platforms:['claude'],visibility:'tabs'}),saved:()=>true,
    find:name=>({path:name}),run:()=>{},get:()=>{throw Error('unexpected lookup');}};
}
test('denied PATH candidates remain distinct from absent commands',()=>{
  const denied=()=>{throw Object.assign(Error(),{code:'EPERM'});};
  assert.equal(locate('hc',os.tmpdir(),denied).code,'EPERM');
  assert.equal(locate('hc','',denied).code,'ENOENT');
});
test('Core lookup failure and profile denial preserve independent evidence without private data',async t=>{
  const opts=fixture(t);
  opts.env={HC_TERMINAL_ID:'t42'};
  opts.read=()=>{throw Object.assign(Error('private'),{code:'EPERM'});};
  opts.get=()=>{throw Object.assign(Error('private'),{code:'ENOENT'});};
  opts.find=name=>name==='hc'?{code:'EACCES'}:{path:name};
  opts.connect=()=>assert.fail('unexpected network request');
  const r=await report('codex',false,opts);
  assert.equal(r.profile,'EPERM');
  assert.equal(r.lookupError,'ENOENT');
  assert.equal(r.tools.hc,'EACCES');
  assert.equal(r.projectReadWrite,'PASS');
  assert.equal(r.githubHTTPS,'UNTESTED');
  assert.ok(r.blockers.length>=2);
  assert.doesNotMatch(JSON.stringify(r),/private|t42/);
  assert.deepEqual(fs.readdirSync(opts.root),[]);
});
test('dual markers never query Core and only explicit network checks connect',async t=>{
  const opts=fixture(t);
  opts.env={HC_TERMINAL_ID:'t42',HERDR_ENV:'1'};
  let calls=0;
  opts.get=()=>{calls++;};
  opts.connect=async ()=>'HTTP 200';
  const r=await report('agy',true,opts);
  assert.equal(r.githubHTTPS,'HTTP 200');
  assert.equal(r.profile,'DISABLED');
  assert.equal(r.caller,'choose-runtime');
  assert.equal(calls,0);
});
test('live Core still requires identity and visible tabs require the desktop CLI',async t=>{
  const opts=fixture(t);
  opts.env={HC_TERMINAL_ID:'t1'};
  opts.get=address=>({address,state:'live',pid:222});
  opts.find=name=>name==='herdr-app'?{code:'ENOENT'}:{path:name};
  const r=await report('claude',false,opts);
  assert.equal(r.profile,'SELECTED');
  assert.equal(r.caller,'verify-caller-identity');
  assert.match(r.launch,/UNTESTED/);
  assert.match(r.blockers.join(' '),/desktop/);
});
test('TUI callers cannot silently substitute splits for Core layouts',async t=>{
  const opts=fixture(t);
  opts.env={HERDR_ENV:'1'};
  for(const visibility of ['tabs','background','split']){
    opts.read=()=>({platforms:['claude'],visibility});
    const r=await report('claude',false,opts);
    assert.equal(r.caller,'verify-caller-pane');
    assert.equal(r.blockers.some(b=>b.includes('requires Core')),visibility!=='split');
  }
});
test('setup diagnostics run in an empty project and reject unsupported clients or flags',t=>{
  const {root}=fixture(t);
  const run=(...args)=>spawnSync(process.execPath,[path.resolve(__dirname,'../setup.cjs'),'--check-client',...args],
    {cwd:root,encoding:'utf8',env:{...process.env,HOME:root,USERPROFILE:root,HC_TERMINAL_ID:'',HERDR_ENV:''}});
  for(const host of ['codex','claude','agy']){
    const result=run(host);
    assert.equal(result.status,0,result.stderr);
    const r=JSON.parse(result.stdout);
    assert.equal(r.clientLabel,host);
    assert.equal(r.profile,'NO SAVED PROFILE');
    assert.equal(r.runtime,'none');
    assert.equal(r.projectReadWrite,'PASS');
  }
  assert.equal(run('other').status,2);
  assert.equal(run('codex','--install').status,2);
  assert.deepEqual(fs.readdirSync(root),[]);
});
