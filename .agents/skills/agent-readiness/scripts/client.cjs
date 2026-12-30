'use strict';
const fs=require('node:fs');
const path=require('node:path');
const https=require('node:https');
const {execFileSync}=require('node:child_process');
const prefs=require('../../cletus-orchestration-heavy/scripts/preferences.cjs');
const {detect,lookup}=require('./runtime.cjs');
const {locate}=require('./probe.cjs');

const advice={
  codex:'Check /status and /debug-config for the active profile and managed restrictions. In Core start Codex with --no-daemon.',
  claude:'Check /permissions and the shell used by Claude Code. In WSL verify the Linux installation and home directory.',
  agy:'Check /config for terminal sandbox restrictions on the project, CLI folders and ~/.config/herdr-orchestration.'
};
function instructions(hosts){
  for(const host of hosts){
    console.log(host+' session UNTESTED. Inside that client run node setup.cjs --check-client '+host);
    console.log(advice[host]);
  }
}
function projectAccess(root){
  let directory;
  try {
    fs.accessSync(root,fs.constants.R_OK);
    directory=fs.mkdtempSync(path.join(root,'.herdr-check-'));
    const file=path.join(directory,'probe');
    fs.writeFileSync(file,'ok',{flag:'wx'});
    if(fs.readFileSync(file,'utf8')!=='ok') throw Error();
    return 'PASS';
  } finally {
    if(directory){
      fs.rmSync(path.join(directory,'probe'),{force:true});
      fs.rmdirSync(directory);
    }
  }
}
function network(){
  return new Promise(resolve=>{
    const req=https.request('https://github.com/',{method:'HEAD'},res=>{
      res.resume();
      resolve('HTTP '+res.statusCode);
    });
    const timer=setTimeout(()=>req.destroy(Object.assign(Error(),{code:'ETIMEDOUT'})),6000);
    req.on('error',e=>resolve(e.code||'FAILED'));
    req.on('close',()=>clearTimeout(timer));
    req.end();
  });
}
function check(fn){
  try{return fn();}catch(e){return e.code||'FAILED';}
}
async function report(host,online=false,options={}){
  if(!prefs.hosts.includes(host)) throw Error('Choose codex, claude or agy.');
  const {root=process.cwd(),env=process.env,read=prefs.read,find=locate,get=lookup,
    saved=()=>fs.existsSync(prefs.file()),
    connect=network,run=execFileSync}=options;
  let settings;
  const profile=check(()=>{
    settings=read();
    if(!saved()) return 'NO SAVED PROFILE';
    return settings.platforms.includes(host)?'SELECTED':'DISABLED';
  });
  const runtime=detect(env,get);
  const tools={};
  for(const name of [host,'git','hc','herdr-app','herdr']){
    const result=find(name);
    tools[name]=result.path?'FOUND':result.code;
    if(name==='git'&&result.path) tools.git=check(()=>{
      run(result.path,['--version'],{stdio:'ignore',timeout:5000,windowsHide:true});
      return 'PASS';
    });
  }
  const projectReadWrite=check(()=>projectAccess(root));
  const blockers=[];
  if(profile!=='SELECTED') blockers.push('Confirm client authorization and profile access');
  if(tools[host]!=='FOUND') blockers.push('Check client executable access');
  if(projectReadWrite!=='PASS') blockers.push('Check project folder access');
  if(runtime.runtime==='core'){
    if(runtime.check!=='verify-caller-identity') blockers.push('Verify the live Core terminal');
    if(settings?.visibility==='tabs'&&tools['herdr-app']!=='FOUND') blockers.push('Check desktop CLI access for tabs');
  } else if(runtime.runtime==='tui'){
    if(tools.herdr!=='FOUND') blockers.push('Check TUI executable access');
    if(['tabs','background'].includes(settings?.visibility)){
      blockers.push('The selected layout requires Core. Start in Core or obtain approval for a TUI split.');
    }
  } else blockers.push(runtime.runtime==='ambiguous'?'Choose Core or TUI':'Start in a managed terminal');
  return {clientLabel:host,profile,tools,projectReadWrite,blockers,
    githubHTTPS:online?await connect():'UNTESTED',
    runtime:runtime.runtime,caller:runtime.check,lookupError:runtime.code,
    launch:'UNTESTED. Verify caller identity, client sign-in and worker permissions before dispatch.',
    guidance:advice[host]};
}
function main(args){
  if(!prefs.hosts.includes(args[0]) || !(args.length===1 || (args.length===2 && args[1]==='--network'))){
    console.error('Usage: node client.cjs codex|claude|agy [--network]');
    process.exitCode=2;
    return;
  }
  return report(args[0],args.length===2).then(result=>console.log(JSON.stringify(result,null,2)))
    .catch(error=>{console.error(error.code||'Check failed');process.exitCode=2;});
}
if(require.main===module) main(process.argv.slice(2));
module.exports={report,instructions,main};
