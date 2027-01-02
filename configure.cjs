'use strict';
const readline=require('node:readline');
const prefs=require('./.agents/skills/cletus-orchestration-heavy/scripts/preferences.cjs');
const {inspect}=require('./.agents/skills/agent-setup/scripts/probe.cjs');
const fs=require('node:fs');
// The questions a first setup cannot answer for the user are parameters. Everything else is the shared default.
function recommended([tools,email,...rest]){
  if(!tools||!email||rest.length) throw Error('Use node configure.cjs --recommended TOOLS EMAIL, for example codex,claude noreply');
  if(fs.lstatSync(prefs.file(),{throwIfNoEntry:false})) throw Error('You already have saved settings, so nothing was changed. Run node configure.cjs to edit them.');
  const p=structuredClone(prefs.defaults);
  p.platforms=list(tools);
  p.gitPrivacy=email.toLowerCase();
  if(p.platforms.length===1) p.codeReview='independent';
  prefs.save(p);
  console.log(JSON.stringify(p,null,2));
  console.log('Saved. Install the skills with node setup.cjs --install');
  return true;
}
const list=text=>text.toLowerCase().split(',').map(h=>h.trim());
function yes(answer){
  if(['yes','y'].includes(answer)) return true;
  if(['no','n'].includes(answer)) return false;
  throw Error('Answer yes or no. No settings saved.');
}
async function main(args){
  if(args[0]==='--recommended') return recommended(args.slice(1));
  if(args.length>1 || (args.length && !['--show','--privacy','--handoffs','--help'].includes(args[0]))) throw Error('Use node configure.cjs [--show | --privacy | --handoffs | --recommended TOOLS EMAIL | --help]');
  if(args[0]==='--help') return console.log('Run node configure.cjs to edit your personal profile, --privacy for Git email policy, --handoffs for usage thresholds. --show prints the effective values without saving.\n--recommended saves the recommended settings without questions, for a first setup only. An agent can run it once you have chosen the tools and the email policy. For example: node configure.cjs --recommended codex,claude noreply');
  const tools=inspect().tools;
  const found=prefs.hosts.filter(h=>tools[h]);
  const path=prefs.file();
  const p=prefs.read();
  console.log('CLI candidates on PATH:',found.join(', ')||'none detected','(verify access separately)');
  console.log(fs.existsSync(path)?'Personal settings:':'No profile. Shared defaults:',path);
  p.handoff ??= structuredClone(prefs.defaults.handoff);
  p.gitPrivacy ??= 'ask';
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
    console.log('Press Enter to accept the value in brackets.');
    const privacy=async fallback=>{
      console.log('Your email in commits: noreply keeps it private with your GitHub noreply address, existing uses your real one, ask decides for each project.');
      console.log('This does not change your Git settings or past commits. With noreply, Efficient stops if Git is set to another address.');
      p.gitPrivacy=await ask('Email (noreply/existing/ask)',fallback);
    };
    let detailed=!first;
    if(first || !args.length){
      console.log('Choose only the AI tools you allow to read your projects: codex, claude, and agy for Antigravity. One is enough. With two or more, a different AI reviews the work.');
      p.platforms=list(await ask('AI tools, separated by commas',p.platforms.join(',')));
      if(p.platforms.length===1 && p.codeReview==='platform'){
        console.log('One host cannot cross-review. Independent uses a fresh non-author session.');
        p.codeReview='independent';
      }
      if(first){
        await privacy('noreply');
        detailed=!yes(await ask('Use the recommended settings for everything else (yes/no)?','yes'));
      }
      if(detailed) for(const [key,choices] of Object.entries(prefs.options))
        p[key]=await ask(key+' ('+choices.join('/')+')',p[key]);
      if(detailed) p.maxWorkers=Number(await ask('Maximum concurrent workers excluding lead',p.maxWorkers));
    }
    if((first && detailed) || args[0]==='--handoffs'){
      const h=p.handoff;
      console.log('Remaining subscription percentages. Prefer > prepare > transfer > 0.');
      for(const key of ['prefer','prepare','transfer']) h[key]=Number(await ask(key,h[key]));
      h.workers=await ask('Workers (automatic/ask/manual)',h.workers);
      h.lead=await ask('Lead (ask/manual)',h.lead);
      h.frequency=await ask('Checkpoint frequency (milestones/manual)',h.frequency);
    }
    if(!first && (!args.length || args[0]==='--privacy')) await privacy(p.gitPrivacy);
    prefs.validate(p);
    console.log(JSON.stringify(p,null,2));
    console.log('Automatic permits eligible delegation without another prompt. Release and memory still need approval.');
    if(!yes(await ask('Save these settings (yes/no)?',first?'yes':'no'))) {console.log('No changes.');return false;}
    prefs.save(p);
    console.log('Saved. Preview with node sync.cjs --check. Deselected installations stay untouched.');
    return true;
  } finally {rl.close();}
}
module.exports=main;
if(require.main===module) main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=2;});
