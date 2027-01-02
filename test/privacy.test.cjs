'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const prefs=require('../.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
const workspace=require('../.agents/skills/cletus-orchestration-heavy/scripts/workspace.cjs');
const script=path.resolve(__dirname,'../.agents/skills/agent-release/scripts/privacy.cjs');
const masked='123+test@users.noreply.github.com',personal='someone@private.test';
function fixture(t){
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'git privacy '));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)));
  Object.assign(env,{HOME:home,USERPROFILE:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path.join(home,'unused')});
  const launch=(exe,args,extra={},input)=>spawnSync(exe,args,{env:{...env,...extra},cwd:home,encoding:'utf8',input});
  const git=(...args)=>{
    const r=launch('git',args);
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  function check(args,extra={}){
    const r=launch(process.execPath,[script,...args],extra);
    assert.equal(r.stderr,'');
    assert.ok(!r.stdout.includes(personal)&&!r.stdout.includes(home));
    return {...JSON.parse(r.stdout),exit:r.status};
  }
  const save=gitPrivacy=>prefs.save({...prefs.defaults,gitPrivacy},home);
  return {home,git,check,save,launch};
}
function repo(t){
  const f=fixture(t);
  f.git('init','-b','main');
  f.git('config','user.name','Tester');
  f.git('config','user.email',masked);
  f.save('noreply');
  f.git('commit','--allow-empty','-m','start');
  return f;
}
test('first install cancels or saves selected platforms and email policy, existing config stays unchanged',t=>{
  const {launch,home}=fixture(t);
  const install=input=>launch(process.execPath,[path.resolve(__dirname,'../setup.cjs'),'--install'],{},input);
  const answers='claude\nexisting\nno\nask\npair\nadaptive\nall\nindependent\ntabs\n1\n30\n20\n10\nautomatic\nask\nmilestones\n';
  assert.equal(install('').status,2);
  assert.equal(install(answers+'no\n').status,1);
  assert.deepEqual(fs.readdirSync(home),[]);
  assert.equal(install(answers+'yes\n').status,0);
  assert.equal(prefs.read(home).gitPrivacy,'existing');
  assert.ok(fs.existsSync(path.join(home,'.claude/skills/agent-release/scripts/privacy.cjs')));
  assert.ok(!fs.existsSync(path.join(home,'.agents')));
  assert.equal(install('').status,0);
  assert.equal(prefs.read(home).gitPrivacy,'existing');
});
test('effective identities, per-repository choices and old profiles',t=>{
  const {home,git,check,save}=repo(t);
  assert.equal(check(['commit']).exit,0);
  for(const key of ['GIT_AUTHOR_EMAIL','GIT_COMMITTER_EMAIL']) assert.equal(check(['commit'],{[key]:personal}).exit,1);
  git('config','user.email',personal);
  assert.equal(check(['commit']).exit,1);
  const legacy=structuredClone(prefs.defaults);
  delete legacy.gitPrivacy;
  prefs.save(legacy,home);
  assert.equal(check(['commit']).policy,'ask');
  git('config','--local','herdr.emailPolicy','existing');
  assert.equal(check(['commit']).exit,0);
  save('noreply');
  assert.equal(check(['commit']).exit,1);
  git('config','--local','herdr.emailPolicy','noreply');
  save('existing');
  assert.equal(check(['commit']).exit,1);
  const state=workspace.init(home,prefs.read(home));
  assert.ok(!Object.hasOwn(state.policy,'gitPrivacy'));
  save('ask');
  assert.ok(!workspace.report(state,prefs.read(home)).pending.some(x=>x.includes('Profile changed')));
});
test('only the strict local noreply rule can resolve policy without a readable profile',t=>{
  const {home,git,check}=repo(t);
  fs.writeFileSync(prefs.file(home),'invalid');
  git('config','--local','herdr.emailPolicy','existing');
  assert.equal(check(['commit']).exit,2);
  git('config','--local','herdr.emailPolicy','noreply');
  assert.equal(check(['commit']).exit,0);
  assert.equal(check(['commit'],{GIT_AUTHOR_EMAIL:personal}).exit,1);
});
test('check exact outgoing history, trailers and annotated taggers',t=>{
  const {git,check}=repo(t);
  const start=git('rev-parse','HEAD');
  git('config','user.email',personal);
  git('commit','--allow-empty','-m','private');
  const old=git('rev-parse','HEAD');
  git('tag','-a','test-tag','-m','tag',start);
  const tag=git('rev-parse','test-tag');
  git('config','user.email',masked);
  git('commit','--allow-empty','-m','next');
  const tip=git('rev-parse','HEAD');
  assert.equal(check(['push',old,tip]).exit,0);
  assert.equal(check(['push',start,tip]).exit,1);
  assert.equal(check(['push','new',tip]).exit,1);
  assert.ok(check(['push','new',tag]).issues.some(x=>x.kind.includes('tagger')));
  assert.equal(check(['push','--all',tip]).exit,2);
  git('commit','--allow-empty','-m','Co-authored-by: Sample <'+personal+'>');
  assert.equal(check(['push',tip,git('rev-parse','HEAD')]).exit,1);
});
test('public checks deleted content, other branches, binary gaps and licenses without exposing values',t=>{
  const {home,git,check}=repo(t);
  const secret='ghp_'+'a'.repeat(24);
  fs.writeFileSync(path.join(home,'private.txt'),[secret,personal,'/home/'+'sample/file'].join('\n'));
  git('add','private.txt');
  git('commit','-m','test');
  git('rm','private.txt');
  git('commit','-m','remove');
  git('branch','other');
  git('switch','-c','clean','HEAD~2');
  fs.writeFileSync(path.join(home,'asset'),Buffer.from([0,1,0]));
  git('add','asset');
  git('commit','-m','asset');
  const before=git('show-ref');
  const r=check(['public']);
  assert.equal(r.exit,2);
  assert.ok(!JSON.stringify(r).includes(secret));
  for(const kind of ['possible credential','possible email','machine path','missing root license']) assert.ok(r.issues.some(i=>i.kind===kind),kind);
  assert.equal(r.counts.commits,4);
  assert.equal(git('show-ref'),before);
});

test('quoted credentials and escaped Windows paths are flagged and redacted',t=>{
  const {home,git,check}=repo(t);
  const value='synthetic'+'123456';
  fs.writeFileSync(path.join(home,'data.json'),JSON.stringify({password:value,path:'C:'+'\\Users\\'+'fixture\\project'}));
  git('add','data.json');
  git('commit','-m','fixture');
  const r=check(['public']);
  assert.equal(r.exit,1);
  assert.ok(r.issues.some(i=>i.kind==='machine path'));
  assert.ok(r.issues.some(i=>i.kind==='possible credential'));
  assert.ok(!JSON.stringify(r).includes(value));
});
