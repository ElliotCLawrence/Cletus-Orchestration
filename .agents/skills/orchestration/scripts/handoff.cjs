'use strict';
// Local, cooperative ownership. No agent control, authentication or remote calls.
const fs=require('node:fs');
const path=require('node:path');
const {isDeepStrictEqual:same}=require('node:util');
const prefs=require('./preferences.cjs');
const {report}=require('./workspace.cjs');
const check=(ok,msg)=>{if(!ok) throw Error(msg);};
const text=x=>typeof x==='string' && !!x.trim();
const roles=['task-manager','designer','builder','reviewer','tester','learner','release'];
const fields=['objective','plan','design','revision','progress','agents','decisions','reviews','tests','approvals','next'];
const effective=prefs.projectPolicy;
function validateKey(key){
  check(key==='orchestrator'||(typeof key==='string' &&
    roles.some(r=>key.startsWith(r+'-') && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(key.slice(r.length+1)))),
    'Use orchestrator or lowercase role-ticket');
}
function directory(dir,create=false){
  if(create&&!fs.existsSync(dir)) fs.mkdirSync(dir,{mode:0o700});
  check(fs.lstatSync(dir).isDirectory(),'Expected a real directory');
  return dir;
}
function read(file){
  check(fs.lstatSync(file).isFile(),'Expected a regular file');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function context(root,profile){
  const dir=directory(path.join(root,'.orchestration'));
  const run=read(path.join(dir,'run.json'));
  const policy=effective(run.policy);
  check(same(policy,effective(profile)),'Reconcile project and personal profile before continuing');
  return {dir,run,policy};
}
function latest(dir,key){
  validateKey(key);
  const file=path.join(dir,key+'.json');
  if(!fs.lstatSync(file,{throwIfNoEntry:false})) return null;
  const s=read(file);
  check(s.key===key && Number.isSafeInteger(s.generation) && s.generation>0 &&
    text(s.owner?.session) && prefs.hosts.includes(s.owner.host) &&
    fields.every(k=>text(s.summary?.[k])),'Invalid ownership record');
  return s;
}
function describe(person){return person.host+' / '+person.session;}
function render(s){
  const lines=['# '+s.key+' handoff, generation '+s.generation,'',
    'Owner: '+describe(s.owner),s.target?'FROZEN pending '+describe(s.target):'Active',
    'Updated: '+s.updated,'','Verify ownership with handoff.cjs status and inspect run.json before acting.'];
  for(const k of fields) lines.push('','## '+k,s.summary[k]);
  return lines.join('\n')+'\n';
}
function save(file,content){
  const tmp=file+'.'+require('node:crypto').randomUUID()+'.tmp';
  fs.writeFileSync(tmp,content,{flag:'wx',mode:0o600});
  fs.renameSync(tmp,file);
}
function status(root,profile=prefs.read()){
  const {dir,run}=context(root,profile);
  return {...ownership(dir),ledger:report(run,profile),workers:run.workers};
}
function ownership(dir){
  const folder=path.join(dir,'handoffs');
  const records=[],ignored=[];
  const lock=path.join(folder,'.ownership-lock');
  if(fs.lstatSync(folder,{throwIfNoEntry:false})){
    for(const name of fs.readdirSync(directory(folder))){
      if(!name.endsWith('.json')) continue;
      const key=name.slice(0,-5);
      try{validateKey(key);}catch{ignored.push(name);continue;}
      records.push(latest(folder,key));
    }
  }
  const locked=!!fs.lstatSync(lock,{throwIfNoEntry:false});
  return {locked,ignored,records};
}
function apply(root,input,profile=prefs.read()){
  const {key,action,actor,target,generation,summary,userApproval,quiescence,verified}=input;
  validateKey(key);
  const dir=directory(path.join(root,'.orchestration'));
  const folder=directory(path.join(dir,'handoffs'),true);
  const lock=path.join(folder,'.ownership-lock');
  try{fs.mkdirSync(lock);}catch(e){
    if(e.code==='EEXIST') throw Error('Ownership locked. Check status and active writers before recovery.');
    throw e;
  }
  try{
    const {policy,run}=context(root,profile);
    const lead=key==='orchestrator';
    const mode=lead?policy.handoff.lead:policy.handoff.workers;
    const identity=x=>{
      check(text(x?.session)&&policy.platforms.includes(x.host),'Invalid session or disabled platform');
      return {host:x.host,session:x.session};
    };
    const who=identity(actor);
    const old=latest(folder,key);
    check(generation===(old?.generation??0),'Stale generation. Read status again');
    const owner=old&&same(old.owner,who);
    const next=old?structuredClone(old):{key,owner:who,history:[]};
    const approval=()=>check(text(userApproval),'Record explicit user approval');
    const drained=()=>check(text(quiescence),'Record evidence of stopped writes and drained jobs');
    const inspected=()=>check(text(verified),'Verify actual revision, ledger, assignments and jobs');
    if(action==='checkpoint'){
      check(!old||(owner&&!old.target),'Only the active owner can checkpoint');
      check(fields.every(k=>text(summary?.[k])),'Missing checkpoint fields: '+fields.join(', '));
      next.summary=Object.fromEntries(fields.map(k=>[k,summary[k]]));
    }else{
      check(old,'Checkpoint required');
      if(action==='offer'){
        check(owner&&!old.target,'Only the active owner can offer');
        if(mode!=='automatic') approval();
        drained();
        next.target=identity(target);
        check(next.target.session!==who.session,'Use a different session');
      }else if(action==='cancel'){
        check(owner&&old.target,'Only the frozen owner can cancel');
        delete next.target;
      }else if(action==='accept'||action==='recover'){
        if(action==='accept') check(same(old.target,who),'Only the nominated session can accept');
        else {
          approval();
          if(old.target&&!same(old.target,who)) check(text(input.targetStopped),'Verify the previous target has also stopped');
          check(who.session!==old.owner.session,'Use a different session');
        }
        drained();
        inspected();
        next.owner=who;
        delete next.target;
      }else throw Error('Unknown handoff action');
    }
    next.generation=generation+1;
    next.updated=new Date().toISOString();
    if(action!=='checkpoint') next.history.push({action,generation:next.generation,at:next.updated,
      from:old.owner,to:next.target||next.owner,targetStopped:input.targetStopped,userApproval,quiescence,verified});
    check(same(run,read(path.join(dir,'run.json'))),'Ledger changed. Reconcile and retry');
    save(path.join(folder,key+'.json'),JSON.stringify(next,null,2)+'\n');
    try{
      save(lead?path.join(dir,'CURRENT.md'):path.join(folder,key+'.md'),render(next));
    }catch{
      throw Error('Ownership JSON committed, Markdown stale. Read status before any retry.');
    }
    return next;
  }finally{fs.rmdirSync(lock);}
}
if(require.main===module){
  try{
    const [cmd,root,file,...extra]=process.argv.slice(2);
    if(cmd==='template'&&!root){
      console.log(JSON.stringify({key:'orchestrator',action:'checkpoint',generation:0,
        actor:{host:'',session:''},summary:Object.fromEntries(fields.map(k=>[k,'']))},null,2));
      process.exitCode=0;
    }else{
      check(root&&!extra.length&&((cmd==='status'&&!file)||(cmd==='apply'&&file)),
        'Use handoff.cjs status ROOT or handoff.cjs apply ROOT INPUT.json');
      console.log(JSON.stringify(cmd==='status'?status(root):apply(root,read(file)),null,2));
    }
  }catch(e){console.error(e.message);process.exitCode=2;}
}
module.exports={apply,status,fields,ownership};
