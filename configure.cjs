'use strict';
const readline=require('node:readline');
const prefs=require('./.agents/skills/orchestration/scripts/preferences.cjs');
const {inspect}=require('./.agents/skills/agent-readiness/scripts/probe.cjs');
const fs=require('node:fs');
async function main(args){
  if(args.length>1 || (args.length && !['--show','--handoffs','--help'].includes(args[0]))) throw Error('Use node configure.cjs [--show | --handoffs | --help]');
  if(args[0]==='--help') return console.log('Run node configure.cjs to edit your personal profile, --handoffs for usage thresholds. --show prints the effective values without saving.');
  const tools=inspect().tools;
  const found=prefs.hosts.filter(h=>tools[h]);
  const path=prefs.file();
  const p=prefs.read();
  console.log('CLI candidates on PATH:',found.join(', ')||'none detected','(verify access separately)');
  console.log(fs.existsSync(path)?'Personal settings:':'No profile. Shared defaults:',path);
  p.handoff ??= structuredClone(prefs.defaults.handoff);
  if(args[0]==='--show') return console.log(JSON.stringify(p,null,2));
  const first=!fs.existsSync(path);
  if(first&&found.length) p.platforms=found;
  const rl=readline.createInterface({input:process.stdin,output:process.stdout,crlfDelay:Infinity});
  const lines=rl[Symbol.asyncIterator]();
  async function ask(label,fallback){
    process.stdout.write(label+' ['+fallback+'] ');
    const {done,value}=await lines.next();
    if(done) throw Error('Input ended. No settings saved.');
    return value.trim().toLowerCase()||String(fallback);
  }
  try {
    console.log('Enter accepts the value in brackets. Choose only clients you authorize for this workflow.');
    if(first || !args.length){
      p.platforms=(await ask('Platforms separated by commas (codex,claude,agy)',p.platforms.join(','))).split(',').map(h=>h.trim());
      if(p.platforms.length===1 && p.codeReview==='platform'){
        console.log('One host cannot cross-review. Independent uses a fresh non-author session.');
        p.codeReview='independent';
      }
      for(const [key,choices] of Object.entries(prefs.options))
        p[key]=await ask(key+' ('+choices.join('/')+')',p[key]);
      p.maxWorkers=Number(await ask('Maximum concurrent workers excluding lead',p.maxWorkers));
    }
    if(args[0]==='--handoffs'){
      const h=p.handoff;
      console.log('Remaining subscription percentages. Prefer > prepare > transfer > 0.');
      for(const key of ['prefer','prepare','transfer']) h[key]=Number(await ask(key,h[key]));
      h.workers=await ask('Workers (automatic/ask/manual)',h.workers);
      h.lead=await ask('Lead (ask/manual)',h.lead);
      h.frequency=await ask('Checkpoint frequency (milestones/manual)',h.frequency);
    }
    prefs.validate(p);
    console.log(JSON.stringify(p,null,2));
    console.log('Automatic permits eligible delegation without another prompt. Release and memory still need approval.');
    if(await ask('Save these settings (yes/no)?','no')!=='yes') return console.log('No changes.');
    prefs.save(p);
    console.log('Saved. Preview with node sync.cjs --check. Deselected installations stay untouched.');
  } finally {rl.close();}
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=2;});
