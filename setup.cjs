'use strict';
const {inspect} = require('./.agents/skills/agent-readiness/scripts/probe.cjs');
const sync = require('./sync.cjs');
const prefs=require('./.agents/skills/orchestration/scripts/preferences.cjs');
const args = process.argv.slice(2);
const usage = 'Usage: node setup.cjs [--install | --help]';
if(args.length > 1 || (args.length && !['--install','--help'].includes(args[0]))) {
  console.error(usage);
  process.exitCode = 2;
} else if(args[0] === '--help') {
  console.log(usage + '\nPreview by default. --install adds missing skills for selected clients without replacing edits.');
} else {
  try {
    const {os,arch,node,tools,herdr} = inspect();
    console.log('Platform:',os,arch,'Node:',node);
    const profile=prefs.read();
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
      console.log('Skill files verified. Open fresh sessions and run agent-readiness.');
    } else {
      console.log(changes,'differing or absent skill folders. No changes made.');
      console.log('Run node setup.cjs --install for a fresh install, or node sync.cjs --check before updating.');
    }
    if(missing.length) console.log('Check missing tools in .agents/skills/agent-setup/references/bootstrap.md:',missing.join(', '));
  } catch(error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
