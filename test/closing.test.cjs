'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const script=require.resolve('../.agents/skills/cletus-orchestration-heavy/scripts/closing.cjs');
const {check}=require(script);
const root=path.resolve('shop');
const live=(address,pid,created_ms,more={})=>({address,pid,created_ms,name:null,parent:null,state:'live',agent:'codex',cwd:root,argv:['SECRET PROMPT'],...more});
function run(workers,terminals=[],more={}){
  // A full launch record, unless a test leaves something out.
  workers=workers.map(w=>w.address&&w.pid?{coreName:null,parent:null,...w}:w);
  const all=Object.fromEntries(terminals.map(t=>[t.address,t]));
  return check({workers},{root,lead:'t1',terminals,lookup:a=>Object.hasOwn(all,a)?all[a]:null,...more});
}
const why=r=>r.open.map(o=>o.why);

test('a run is ready only when its workers are really gone',()=>{
  const w={address:'t2',ticket:'B1',role:'builder',pid:5,created_ms:9};
  assert.equal(run([{...w,status:'closed'}]).ready,true);
  assert.deepEqual(why(run([{...w,status:'working'}],[live('t2',5,9)])),['still open']);
  assert.deepEqual(why(run([{...w,status:'closed'}],[live('t2',5,9)])),['recorded as closed, but still open']);
  assert.deepEqual(why(run([{...w,status:'working'}])),['gone, but not recorded as closed']);
  assert.deepEqual(why(run([{...w,status:'closed'}],[live('t2',5,9,{state:'finished'})])),['ended, but its terminal is still listed']);
  const r=run([{...w,status:'working'}],[live('t2',5,9)]);
  assert.equal(r.ready,false);
  assert(!JSON.stringify(r).includes('SECRET'),'command lines are not printed');
});
test('a worker the user wants to keep does not block, and is reported',()=>{
  const r=run([{address:'t2',pid:5,created_ms:9,status:'idle',keepOpen:'User wants to ask it more'}],[live('t2',5,9)]);
  assert.equal(r.ready,true);
  assert.equal(r.kept[0].reason,'User wants to ask it more');
});
test('someone else at the same address is never offered for closing',()=>{
  const other=[live('t2',6,10)];
  assert.match(run([{address:'t2',pid:5,created_ms:9,status:'working'}],other).open[0].next,/Leave that terminal alone/);
  assert.equal(run([{address:'t2',pid:5,created_ms:9,status:'closed'}],other).ready,true);
  assert.match(why(run([{address:'t2',pid:5,created_ms:9,status:'closed'}],[live('t2',7,9)]))[0],/pid changed/);
  // A finished terminal of somebody else, a changed parent or name, and the lead itself.
  const done=[live('t2',6,10,{state:'finished'})], w={address:'t2',pid:5,created_ms:9,status:'closed'};
  assert.equal(run([w],done).ready,true);
  assert.match(run([{...w,status:'working'}],done).open[0].next,/Leave that terminal alone/);
  assert.match(run([{...w,parent:'t1'}],[live('t2',5,9,{parent:'t8'})]).open[0].next,/ask the user/);
  assert.match(run([{...w,coreName:'b1'}],[live('t2',5,9,{name:'mine'})]).open[0].next,/ask the user/);
  assert.match(run([{...w,address:'t1'}],[live('t1',5,9)]).open[0].next,/Never close it/);
  for(const missing of ['coreName','parent'])
    for(const state of ['live','finished'])
      assert.match(run([{...w,[missing]:undefined}],[live('t2',5,9,{state})]).open[0].next,/Ask the user/,missing+' '+state);
  assert.match(run([{address:'t2',status:'closed'}],other).open[0].next,/Ask the user/);
});
test('an unknown answer never counts as closed',()=>{
  const w=[{address:'t2',pid:5,created_ms:9,status:'closed'}];
  assert.equal(run(w,[],{terminals:undefined}).ready,false);
  assert.equal(run(w,[],{lookup:()=>undefined}).ready,false);
  for(const odd of [{},{...live('t2',5,9),state:'paused'},{...live('t2',5,9),created_ms:undefined},live('t9',5,9)])
    assert.match(why(run(w,[],{lookup:()=>odd}))[0],/no clear answer/,JSON.stringify(odd));
  assert.equal(run([],[],{terminals:undefined}).ready,true,'a run without workers does not need Herdr');
});
test('reservations and workers outside Herdr are listed until they are settled',()=>{
  assert.deepEqual(why(run([{status:'pending'},{status:'working',role:'tester',transport:'native'},{status:'closed',transport:'tui'}])),
    ['reserved, with no launch recorded','ran outside Core, so it cannot be looked up']);
  const far=run([{status:'closed',address:'vps/t3',closedEvidence:'hc ls --all on vps no longer lists t3'}]);
  assert.equal(far.ready,true);
  assert.match(far.byHand[0].evidence,/no longer lists/);
  assert.equal(run([{status:'closed',address:'vps/t3',closedEvidence:'x'}],[live('vps/t3',5,9)]).ready,false,'nor what it says about another computer');
  assert.equal(run([{status:'idle',address:'vps/t3',keepOpen:'User still uses it'}],[live('vps/t3',5,9)]).kept.length,1);
  assert.equal(run([{status:'working',address:'vps/t3',closedEvidence:'x'}]).ready,false);
  assert.equal(run([{status:'closed',address:'t2',pid:5,created_ms:9,closedEvidence:'x'}],[live('t2',5,9)]).ready,false,'a note never outweighs what Herdr says');
  assert.equal(run([{status:'idle',transport:'tui',keepOpen:'User still uses it'}]).kept.length,1);
  // A launch that was never fully written down may have left a worker behind.
  assert.match(run([{status:'pending',tab:'B1 builder'}]).open[0].next,/hc ls --all/);
  for(const part of [{},{address:'work/t2'},{address:'work/t2',transport:'tui'},{tab:'B1 builder'},{name:'B1 builder'},{coreName:'b1'},{pid:5}])
    assert.match(why(run([{status:'closed',...part}]))[0],/no usable Core address/,JSON.stringify(part));
});
test('other agents in the project are mentioned, without blocking',()=>{
  const r=run([],[live('t1',1,1),live('t3',2,2,{cwd:path.join(root,'src'),where:'Shop / 2'}),live('t4',3,3,{cwd:path.resolve('shop-2')}),live('t5',4,4,{agent:null})]);
  assert.equal(r.ready,true);
  assert.deepEqual(r.notRecorded,[{address:'t3',agent:'codex',where:'Shop / 2'}]);
});
test('the command reports its exit codes and changes nothing',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'closing-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'.orchestration','run.json');
  const go=()=>spawnSync(process.execPath,[script,dir],{encoding:'utf8',env:{...process.env,PATH:'',Path:''}});
  assert.equal(go().status,2);
  fs.mkdirSync(path.dirname(file));
  for(const [data,code] of [['{"workers":[]}',0],['{"workers":[{"address":"t2","status":"closed"}]}',1],['{"workers":{}}',2],['{',2]]){
    fs.writeFileSync(file,data);
    assert.equal(go().status,code,data);
    assert.equal(fs.readFileSync(file,'utf8'),data);
  }
});
