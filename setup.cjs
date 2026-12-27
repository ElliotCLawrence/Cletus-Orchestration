'use strict';
const {inspect} = require('./.agents/skills/agent-readiness/scripts/probe.cjs');
const sync = require('./sync.cjs');
const prefs=require('./.agents/skills/orchestration/scripts/preferences.cjs');
const fs=require('node:fs');
const args = process.argv.slice(2);
const usage = 'Usage: node setup.cjs [--install | --help]';
if(args.length > 1 || (args.length && !['--install','--help'].includes(args[0]))) {
  console.error(usage);
  process.exitCode = 2;
} else if(args[0] === '--help') {
  console.log(usage + '\nPreview by default. --install configures new users and adds missing skills for selected clients without replacing edits.');
} else {
  async function install(){
    const {os,arch,node,tools,herdr} = inspect();
    console.log('Platform:',os,arch,'Node:',node);
    if(!fs.existsSync(prefs.file())){
      if(args[0]==='--install'){
        if(!await require('./configure.cjs')([])){
          console.log('Installation canceled.');
          process.exitCode=1;
          return;
        }
      }else console.log('Preview uses defaults. First install runs the configuration wizard.');
    }
    const profile=prefs.read();
    console.log('Git email policy:',profile.gitPrivacy??'ask','- change with node configure.cjs --privacy');
    console.log('Selected clients:',profile.platforms.join(', '),'- run node configure.cjs to change');
    const missing = [];
    for(const name of ['git','gh','hc','herdr-app','herdr',...profile.platforms]) {
      console.log(name,tools[name] || 'not on PATH');
      if(!tools[name] && !['hc','herdr-app','herdr'].includes(name)) missing.push(name);
    }
    if(!tools.hc && !tools.herdr) missing.push('hc (Core) or herdr (TUI)');
    console.log('Runtime markers:',herdr.runtime,herdr.check,'(no terminal commands run)');
    console.log('Checking skill folders. This does not install applications or sign in.');
    const changes = sync({check:true});
    if(args[0] === '--install') {
      sync({installOnly:true});
      if(sync({check:true,log:()=>{}})) throw Error('Skill verification failed.');
      const result=require('./.agents/skills/agent-readiness/scripts/probe.cjs').probe();
      console.log('Readiness (temporary environment): file execution',result.fileExecution,'local Git',result.localGit);
      console.log('Skill files verified. Open fresh sessions and run agent-readiness.');
    } else {
      console.log(changes,'differing or absent skill folders. No changes made.');
      console.log('Run node setup.cjs --install for a fresh install, or node sync.cjs --check before updating.');
    }
    if(missing.length) console.log('Check missing tools in .agents/skills/agent-setup/references/bootstrap.md:',missing.join(', '));
  }
  install().catch(error=>{
    console.error(error.message);
    process.exitCode = 2;
  });
}
