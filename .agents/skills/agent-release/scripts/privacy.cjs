'use strict';
// Read-only, offline checks. Never print Git output, matched strings or paths.
const {spawnSync}=require('node:child_process');
const prefs=require('../../cletus-orchestration-heavy/scripts/preferences.cjs');
const [mode,...args]=process.argv.slice(2);
const result={mode:'unknown',issues:[],incomplete:[],counts:{commits:0,tags:0,blobs:0,trees:0}};
const env={...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'};
const maxBuffer=64*1024*1024;
function git(argv,input,optional=false){
  const r=spawnSync('git',argv,{env,input,maxBuffer,windowsHide:true});
  if(optional && r.status===1) return '';
  if(r.status!==0||r.error) throw Error();
  return r.stdout;
}
const line=(...argv)=>git(argv).toString().trim();
const config=(...argv)=>git(['config',...argv],undefined,true).toString().trim();
const noreply=v=>/^(?:[0-9]+\+)?[\w-]+@users\.noreply\.github\.com$/i.test(v); // company-managed names have a "_"
const finding=(kind,id='')=>{
  if(result.issues.length<100) result.issues.push({kind,object:id.slice(0,12)});
  else if(!result.incomplete.includes('additional findings omitted')) result.incomplete.push('additional findings omitted');
};
function checkIdentity(policy){
  const expected=config('--get','user.email');
  if(!expected || !/^[^<>\s@]+@[^<>\s@]+$/.test(expected)) finding('missing or invalid configured email');
  if(policy==='ask') finding('choose email policy for this repository');
  if(policy==='noreply' && !noreply(expected)) finding('configure a verified GitHub noreply email');
  for(const role of ['AUTHOR','COMMITTER']){
    const id=line('var','GIT_'+role+'_IDENT').match(/<([^<>]+)> \d+ [-+]\d+$/);
    if(!id || id[1]!==expected) finding(role+' identity differs from configured email');
  }
  return expected;
}
const pattern=/[a-z0-9._%+-]{1,128}@[a-z0-9.-]{1,255}\.[a-z]{2,}/gi;
function scan(text,id,expected){
  const personal=email=>!noreply(email) && !(mode==='push' && result.policy==='existing' && email===expected);
  if((text.match(pattern)||[]).some(x=>personal(x)&&!/@example\.invalid$/i.test(x))) finding('possible email',id);
  if(mode!=='public') return;
  if(/(?:[a-z]:[\\/]+users[\\/]+|\/(?:users|home)\/)[^\\/\s]+/i.test(text)) finding('machine path',id);
  if(/(?:github_pat_|gh[pousr]_|sk-)[\w-]{16,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|(?:password|api[_-]?key|secret|token)["']?\s*[:=]\s*["']?[\w+/=-]{10,}|https?:\/\/[^\s/@]+:[^\s/@]+@/i.test(text)) finding('possible credential',id);
  if(text.startsWith('version https://git-lfs.github.com/spec/')) result.incomplete.push('LFS content '+id.slice(0,12));
}
function inspectObject(type,id,bytes,expected){
  const text=bytes.toString('utf8');
  result.counts[type+'s']++;
  if(type==='commit'||type==='tag'){
    const headers=text.split('\n\n',1)[0];
    for(const role of type==='commit'?['author','committer']:['tagger']){
      const address=headers.split('\n').find(l=>l.startsWith(role+' '))?.match(/<([^<>]+)> \d+ [-+]\d+$/)?.[1];
      if(!address||(!noreply(address)&&!(mode==='push'&&result.policy==='existing'&&address===expected)))
        finding('review '+role+' email',id);
    }
  }
  if(type==='tree'){
    let i=0;
    while(i<bytes.length){
      const end=bytes.indexOf(0,i);
      if(end<0) throw Error();
      const entry=bytes.toString('utf8',i,end);
      const name=entry.slice(entry.indexOf(' ')+1);
      if(entry.startsWith('160000 ')) result.incomplete.push('submodule '+id.slice(0,12));
      if(/^(?:\.env(?:\..+)?|\.orchestration|id_rsa|id_ed25519|credentials\.json|.*\.(?:p12|pem|key|bundle))$/i.test(name)) finding('sensitive filename',id);
      scan(name,id,expected);
      i=end+1+id.length/2;
    }
    return;
  }
  if(type==='blob' && (bytes.includes(0)||text.includes('\uFFFD'))){
    result.incomplete.push('binary or non-UTF8 '+id.slice(0,12));
    return;
  }
  scan(text,id,expected);
}
function history(range,expected){
  if(line('rev-parse','--is-shallow-repository')!=='false') result.incomplete.push('shallow repository');
  if(config('--get-regexp','^(extensions\\.partialclone|remote\\..*\\.promisor)$')) {result.incomplete.push('partial clone');return;}
  const list=line('rev-list','--objects','--no-object-names',...range);
  if(!list) {if(mode==='public') result.incomplete.push('no history');return;}
  const meta=git(['cat-file','--batch-check'],list+'\n').toString().trim().split('\n');
  let ids=[],size=0;
  function flush(){
    if(!ids.length) return;
    const data=git(['cat-file','--batch'],ids.join('\n')+'\n');
    let pos=0;
    for(const id of ids){
      const end=data.indexOf(10,pos);
      const [sha,type,n]=data.toString('ascii',pos,end).split(' ');
      if(end<0||sha!==id||!Number.isSafeInteger(+n)) throw Error();
      inspectObject(type,id,data.subarray(end+1,end+1+Number(n)),expected);
      pos=end+2+Number(n);
    }
    if(pos!==data.length) throw Error();
    ids=[];size=0;
  }
  for(const row of meta){
    const [id,type,n]=row.split(' ');
    if(!/^(commit|tag|tree|blob)$/.test(type)||!Number.isSafeInteger(+n)) throw Error();
    if(mode==='push' && !['commit','tag'].includes(type)) continue;
    if(+n>8*1024*1024){result.incomplete.push('large object '+id.slice(0,12));continue;}
    if(size+Number(n)>16*1024*1024||ids.length>=1000) flush();
    ids.push(id);size+=Number(n);
  }
  flush();
}
function run(){
  if(!['commit','push','public'].includes(mode)||args.length!==(mode==='push'?2:0)) throw Error();
  result.mode=mode;
  line('rev-parse','--git-dir');
  if(mode==='public'){
    const refs=line('for-each-ref','--format=%(refname)');
    scan(refs,'',null);
    history(['--all','HEAD'],null);
    const files=line('ls-tree','-r','--name-only','HEAD').split('\n');
    if(!files.some(f=>/^(LICENSE|COPYING)(\.(txt|md))?$/i.test(f))) finding('missing root license');
    if(!files.some(f=>/^(NOTICE|THIRD_PARTY_NOTICES)(\.(txt|md))?$/i.test(f))) finding('review third-party attribution');
    for(const dir of ['herdr','herdr-app','herdr-core']){
      const prefix='.agents/skills/'+dir+'/';
      if(files.includes(prefix+'SKILL.md') && !['LICENSE','ATTRIBUTION.md'].every(n=>files.includes(prefix+n))) finding('missing Herdr license or attribution');
    }
    result.scope='Local reachable Git objects and HEAD license filenames only. Verify remote refs, assets, licensing and skipped content manually. No publication approval.';
    return;
  }
  const local=config('--local','--get','herdr.emailPolicy');
  // The strictest local choice already determines the outcome for every profile.
  if(local==='noreply') result.policy='noreply';
  else {
    const policy=prefs.read().gitPrivacy??'ask';
    result.policy=policy==='ask'&&local==='existing'?'existing':policy;
  }
  const expected=checkIdentity(result.policy);
  if(mode==='push'){
    const [base,tip]=args;
    const length=line('rev-parse','--show-object-format')==='sha256'?64:40;
    for(const id of base==='new'?[tip]:[base,tip]){
      if(id.length!==length||!/^[a-f0-9]+$/.test(id)||!['commit','tag'].includes(line('cat-file','-t',id))) throw Error();
      line('rev-parse','--verify',id+'^{commit}');
    }
    history(base==='new'?[tip]:[tip,'^'+base],expected);
  }
}
try{run();}catch{result.incomplete.push('Unable to complete check. Verify arguments, profile, Git identity, repository and available objects.');}
result.status=result.incomplete.length?'incomplete':result.issues.length?'review required':'no findings in scope';
console.log(JSON.stringify(result,null,2));
process.exitCode=result.incomplete.length?2:result.issues.length?1:0;
