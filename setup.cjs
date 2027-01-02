'use strict';
const {execFileSync} = require('node:child_process');
const {inspect} = require('./.agents/skills/agent-setup/scripts/probe.cjs');
const sync = require('./sync.cjs');
const prefs=require('./.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
const fs=require('node:fs');
const args = process.argv.slice(2);
const names={git:'Git',codex:'Codex',claude:'Claude Code',agy:'Antigravity'};
// What each flow still needs, so that optional tools never look required.
function readiness({node,tools,wrappers,profile,saved}){
  const on=h=>profile.platforms.includes(h);
  const major=Number(node.slice(1).split('.')[0]);
  const efficient=[];
  if(major<24) efficient.push('Node.js 24 or later (this is '+node+')');
  const usable=n=>tools[n] && !wrappers.includes(n);
  const ai=Object.keys(names).filter(n=>n!=='git' && on(n));
  if(!usable('git')) efficient.push('Git');
  if(!ai.some(usable)) efficient.push('an AI tool: '+ai.map(n=>names[n]).join(' or '));
  if(!usable('codex')) efficient.push('the Codex CLI, whose sandbox runs the tests even if Codex gets no work (or your agreement to run tests without a sandbox)');
  const heavy=[];
  if(!tools.git) heavy.push('Git');
  if(!profile.platforms.some(h=>tools[h])) heavy.push('an AI tool: Codex, Claude Code or Antigravity');
  if(!tools.hc && !tools.herdr) heavy.push('Herdr, from https://herdr.dev/ (the desktop app, which also installs Core)');
  const optional=[];
  if(!tools.gh) optional.push('GitHub CLI (gh), for pull requests');
  if(!tools['herdr-app']) optional.push('the Herdr desktop app, to see agents in tabs and spaces');
  const lines=['Found on this computer does not mean signed in. Sign in to each AI tool yourself.',
    'Efficient: '+(efficient.length?'still needs '+efficient.join('; '):'the programs it needs were found'),
    'Heavy: '+(heavy.length?'still needs '+heavy.join('; '):'the programs it needs were found')];
  const ready=ai.filter(usable);
  if(ready.length) lines.push('AI tools that can work: '+ready.map(n=>names[n]).join(', ')+(ready.length===1?'. With a second one, a different AI could review the work':''));
  for(const n of ai) if(wrappers.includes(n)) lines.push(names[n]+' was found only as a script wrapper, often from npm, which Efficient cannot start. Use the vendor\'s own Windows installer');
  if(saved && ai.some(n=>!tools[n])) lines.push('Turned on but not found: '+ai.filter(n=>!tools[n]).map(n=>names[n]).join(', '));
  if(optional.length) lines.push('Optional, not found: '+optional.join('; '));
  if(saved && profile.gitPrivacy==='noreply' && tools.git){
    let email='';
    try{email=execFileSync(tools.git,['config','--global','--get','user.email'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}catch{/* none set */}
    if(!/^(\d+\+)?[a-z0-9-]+@users\.noreply\.github\.com$/i.test(email))
      lines.push('Email: you chose to keep it private, but Git\'s general setting is not a GitHub noreply address. Efficient will stop in any project that does not set one. Find yours at https://github.com/settings/emails');
  }
  if(efficient.length||heavy.length) lines.push('Where to get them: .agents/skills/agent-setup/references/bootstrap.md');
  return lines;
}
const client=require('./.agents/skills/agent-setup/scripts/client.cjs');
const usage = 'Usage: node setup.cjs [--install | --check-client codex|claude|agy [--network] | --help]';
if(args[0]==='--check-client'){
  client.main(args.slice(1));
} else if(args.length > 1 || (args.length && !['--install','--help'].includes(args[0]))) {
  console.error(usage);
  process.exitCode = 2;
} else if(args[0] === '--help') {
  console.log(usage + '\nPreview by default. --install configures new users and adds missing skills for selected clients without replacing edits.\n--check-client creates and removes a temporary folder in the working directory. --network adds a GitHub HTTPS check.');
} else {
  async function install(){
    const {os,arch,node,tools,wrappers,herdr} = inspect();
    console.log('Platform:',os,arch,'Node:',node);
    let profile=prefs.read();
    if(!fs.existsSync(prefs.file())){
      if(args[0]==='--install'){
        if(!await require('./configure.cjs')([])){
          console.log('Installation canceled. No skills were installed.');
          process.exitCode=1;
          return;
        }
        profile=prefs.read();
      }else console.log('No saved settings yet, so this preview assumes the defaults. The first install asks which AI tools to use.');
    }
    console.log('Git email policy:',profile.gitPrivacy??'ask','- change with node configure.cjs --privacy');
    console.log('Selected clients:',profile.platforms.join(', '),'- run node configure.cjs to change');
    client.instructions(profile.platforms);
    for(const name of ['git','gh','hc','herdr-app','herdr','codex','claude','agy'])
      console.log(name,tools[name] || 'not found on PATH');
    const notes = readiness({node,tools,wrappers,profile,saved:fs.existsSync(prefs.file())});
    console.log('Runtime markers:',herdr.runtime,herdr.check,'(no terminal commands run)');
    console.log('Checking skill folders. This does not install applications or sign in.');
    const changes = sync({check:true});
    if(args[0] === '--install') {
      sync({installOnly:true});
      if(sync({check:true,log:()=>{}})) throw Error('Skill verification failed.');
      const result=require('./.agents/skills/agent-setup/scripts/probe.cjs').probe();
      console.log('Readiness (temporary environment): file execution',result.fileExecution,'local Git',result.localGit);
      console.log('Skill files verified. Open fresh sessions and ask agent-setup for a readiness check.');
    } else {
      console.log(changes,'differing or absent skill folders. No changes made.');
      console.log('Run node setup.cjs --install for a fresh install, or node sync.cjs --check before updating.');
    }
    console.log('\n'+notes.join('\n'));
  }
  install().catch(error=>{
    if(['EPERM','EACCES'].includes(error.code)){
      console.error('Access denied. Check profile and folder permissions. Diagnose from the affected client with --check-client codex, claude or agy.');
    }
    console.error(error.message);
    process.exitCode = 2;
  });
}
