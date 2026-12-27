'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const p=require('../.agents/skills/orchestration/scripts/preferences.cjs');
const plan=require('../.agents/skills/orchestration/scripts/plan.cjs');
const workspace=require('../.agents/skills/orchestration/scripts/workspace.cjs');
const profile=changes=>({...structuredClone(p.defaults),...changes});
function temp(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'v2-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  return home;
}
test('wizard cancels safely, saves selected clients and supports a rerun',t=>{
  const home=temp(t);
  const run=input=>spawnSync(process.execPath,[path.join(__dirname,'../configure.cjs')],
    {input,encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}});
  const answers='agy\nask\npair\neconomy\nall\nindependent\ntabs\n2\n35\n20\n10\nautomatic\nask\nmilestones\nnoreply\n';
  assert.equal(run(answers+'no\n').status,0);
  assert(!fs.existsSync(p.file(home)));
  const r=run(answers+'yes\n');
  assert.equal(r.status,0,r.stderr);
  const saved=p.read(home);
  assert.deepEqual(saved.platforms,['agy']);
  assert.equal(saved.maxWorkers,2);
  assert.equal(run('claude,agy\n').status,2);
  assert.deepEqual(p.read(home),saved);
  assert.throws(()=>p.validate({...saved,codeReview:'platform'}));
  assert.throws(()=>p.validate({...saved,maxWorkers:0}));
  assert.throws(()=>p.validate({...saved,unknown:true}));
});
test('activation, adaptive sizes and budget exclude lead',()=>{
  const cap=r=>p.capacity(profile(),r);
  assert.equal(cap({}).decision,'ask');
  assert.equal(cap({}).slots,0);
  assert.equal(cap({explicit:true,size:'quick'}).slots,0);
  assert.equal(cap({approved:true,size:'small'}).slots,1);
  assert.equal(cap({explicit:true,size:'feature',active:3}).slots,1);
  assert.equal(cap({approved:true,size:'project',active:4}).slots,0);
  assert.equal(p.capacity(profile({activation:'explicit'}),{approved:true}).slots,0);
  assert.equal(p.capacity(profile({activation:'automatic',maxWorkers:2})).slots,2);
  assert.throws(()=>cap({active:-1}));
});
test('all seven platform sets preserve seats even in serial waves',()=>{
  for(let i=1;i<8;i++){
    const platforms=p.hosts.filter((_,j)=>i&(1<<j));
    const prefs=profile({platforms,codeReview:platforms.length===1?'independent':'platform'});
    const route=request=>plan(request,undefined,Date.now(),prefs);
    const design=route({role:'design-review',run:{approved:true,mode:'pair'}});
    assert.deepEqual(design.assignments.map(a=>a.host),platforms);
    assert.deepEqual(design.assignments.map(a=>a.wave),platforms.map((_,j)=>j+1));
    const reviewer=route({role:'reviewer',authors:[platforms[0]]}).assignments[0];
    assert.ok(reviewer.freshSession && platforms.includes(reviewer.host));
    if(platforms.length>1) assert.notEqual(reviewer.host,platforms[0]);
    const offline=route({role:'design-review',signals:{observedAt:new Date().toISOString(),hosts:{[platforms[0]]:{available:false}}}});
    assert.equal(offline.blocked[0].host,platforms[0]);
  }
});
test('model independence requires verified base models',()=>{
  const prefs=profile({platforms:['agy'],codeReview:'model',designReview:'independent'});
  const route=authorModels=>plan({role:'reviewer',authors:['agy'],authorModels},undefined,Date.now(),prefs);
  assert.throws(()=>route([]));
  assert.equal(route(['gemini-helium']).assignments[0].model,'gemini-4-neon');
  assert.equal(route(['gemini-helium','gemini-4-neon']).blocked.length,1);
});
test('resume checks authors, exact revisions, profile drift, waivers and usage',t=>{
  const root=temp(t), prefs=profile();
  const state=workspace.init(root,prefs);
  assert.throws(()=>workspace.init(root,prefs));
  assert.equal(fs.readFileSync(path.join(root,'.orchestration/.gitignore'),'utf8').trim(),'*');
  const report=()=>workspace.report(state,prefs);
  const authors=[{host:'codex',session:'author'}];
  const clear=host=>({seat:host,host,session:host,verdict:'clear',revision:'v1',evidence:'checks'});
  state.design={revision:'v1',authors,reviews:p.hosts.map(clear)};
  state.workers=[{host:'agy',tokens:9,status:'closed'},{host:'agy'}];
  assert.deepEqual(report().usage.agy,{reportedTokens:9,unknown:1});
  assert.equal(report().active,1);
  assert.deepEqual(report().pending,[]);
  state.design.reviews[0].session='author';
  assert.equal(report().pending.length,1);
  state.design.reviews[0]={seat:'codex',revision:'v1',verdict:'waived',reason:'offline',userApproval:'confirmed for v1'};
  assert.deepEqual(report().pending,[]);
  state.design.revision='v2';
  assert.equal(report().pending.length,3);
  state.design.revision='v1';
  assert.ok(workspace.report(state,profile({platforms:['codex','agy']})).pending.length);
  const r={...clear('codex'),seat:'independent'};
  state.patches.push({revision:'v1',authors,reviews:[r]});
  assert.equal(report().pending.length,1);
  r.host='claude';
  assert.deepEqual(report().pending,[]);
  r.verdict='waived';
  assert.equal(report().pending.length,1);
});
