'use strict';
// Read-only. Compares the run's workers with what Herdr really has open, before a run finishes and when one resumes.
// It never closes, messages or starts anything, and prints no command lines or screens.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {ADDRESS_RE,checkReceipt}=require('./status.cjs');
const text=v=>typeof v==='string' && !!v.trim();
const isRecord=v=>!!v && typeof v==='object' && !Array.isArray(v);

function hc(args){
  return JSON.parse(execFileSync('hc',args,{encoding:'utf8',timeout:8000,windowsHide:true,stdio:['ignore','pipe','pipe']}));
}
// The terminal, null when Herdr says there is none, or undefined when it did not answer.
function get(address){
  try{const r=hc(['get',address,'--json']);return isRecord(r?.terminal)?r.terminal:isRecord(r)?r:undefined;}
  catch(e){
    try{if(JSON.parse(String(e.stdout||e.stderr)).error.kind==='not_found') return null;}catch{/* no clear answer */}
    return undefined;
  }
}
function list(){
  // Asking for the list could start Herdr, so check first that it is running.
  try{return Number.isInteger(hc(['server','status','--json']).pid)?hc(['ls','--json']).terminals:undefined;}
  catch{return undefined;}
}
function inside(root,folder){
  if(!text(folder)) return false;
  const rel=path.relative(path.resolve(root),path.resolve(folder));
  return rel===''||(rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel));
}
function check(run,{root,lead,terminals,lookup}){
  if(!isRecord(run)||!Array.isArray(run.workers)||!run.workers.every(isRecord)) throw Error('run.json needs a list of workers');
  const open=[],kept=[],byHand=[],running=Array.isArray(terminals);
  for(const w of run.workers){
    const label={...(text(w.ticket)&&{ticket:w.ticket}),...(text(w.role)&&{role:w.role}),...(text(w.address)&&{address:w.address}),...((text(w.tab)||text(w.name))&&{tab:text(w.tab)?w.tab:w.name})};
    const add=(why,next)=>open.push({...label,why,next});
    const closed=w.status==='closed', reachable=text(w.address)&&ADDRESS_RE.test(w.address);
    if(!reachable){
      // Without an address nothing can be looked up. Only a worker recorded as running elsewhere may be settled by hand.
      const elsewhere=['native','tui'].includes(w.transport)&&w.address==null;
      const remote=text(w.address)&&/^[\w.-]+\/t[a-z0-9]+$/.test(w.address);
      const listed=remote&&running&&terminals.some(t=>isRecord(t)&&t.address===w.address&&t.state==='live');
      if((elsewhere||remote)&&text(w.keepOpen)&&!closed) kept.push({...label,reason:w.keepOpen});
      else if(elsewhere&&!closed) add('ran outside Core, so it cannot be looked up','Confirm by hand that it ended, then mark it closed.');
      else if(elsewhere) continue;
      else if(closed&&listed) add('recorded as closed, but its address is still live on the other computer','Check there whether it is this worker. If it is, close it or ask the user. If not, leave that terminal alone, move the old address into closedEvidence and say how you checked.');
      else if(closed&&text(w.closedEvidence)) byHand.push({...label,evidence:w.closedEvidence});
      else if(w.status==='pending') add('reserved, with no launch recorded','Look for its name or tab in hc ls --all and herdr-app ls. It may have started just before a crash. Release the reservation only if it is in neither.');
      else add('has no usable Core address','Look for it by name in hc ls --all and herdr-app ls, then complete the record. If it never ran in Core, record transport as native or tui. If it ran on another computer, or its address is lost, check by hand that it is gone, then mark it closed and record how you checked as closedEvidence.');
      continue;
    }
    if(w.address===lead){ add('this is the address of the session running this check','Never close it. Correct the record.'); continue; }
    const t=running?lookup(w.address):undefined;
    if(t===undefined||(t!==null&&!(t.address===w.address&&['live','finished'].includes(t.state)&&Number.isFinite(t.created_ms)&&Number.isInteger(t.pid)))){
      add('Herdr gave no clear answer, so this is unknown','Try again once Herdr is running. Do not assume it is closed.'); continue;
    }
    if(t===null){
      if(!closed) add('gone, but not recorded as closed','Save what is left of its handoff, check that no tab is left, then mark it closed. Nothing needs to be ended.');
      continue;
    }
    // Who it is comes first, so that nothing below is ever said about somebody else's terminal.
    const {receipt,mismatches:differs}=checkReceipt({address:w.address,pid:w.pid,created_ms:w.created_ms,parent:w.parent,name:w.coreName},t);
    if(differs.includes('created_ms')&&Number.isFinite(w.created_ms)){
      // The address now belongs to something else, so the worker itself is gone.
      if(!closed) add('this address no longer matches the launch record','Leave that terminal alone. Find out what happened to the worker, then correct the record.');
    }
    else if(differs.length) add(t.state+', but its '+differs.join(' and ')+' changed since launch','Look at what it is doing and ask the user before touching it.');
    else if(receipt!=='matched') add(t.state+', but its launch record is incomplete','It needs coreName, parent, pid and created_ms. Ask the user before touching it.');
    else if(t.state==='finished') add(closed?'ended, but its terminal is still listed':'ended, but not recorded as closed','Save its handoff if that is still missing, remove the finished terminal, then mark it closed.');
    else if(text(w.keepOpen)) kept.push({...label,reason:w.keepOpen});
    else if(closed) add('recorded as closed, but still open','Close it with the closing steps.');
    else add('still open','Close it with the closing steps, or record keepOpen if the user wants it to stay.');
  }
  const ours=new Set([lead,...run.workers.map(w=>w.address)]);
  const notRecorded=(terminals??[]).filter(t=>isRecord(t)&&t.state==='live'&&text(t.agent)&&ADDRESS_RE.test(t.address)&&!ours.has(t.address)&&inside(root,t.cwd))
    .map(t=>({address:t.address,agent:t.agent,where:t.where}));
  return {ready:!open.length,herdr:running?'checked':'not running or not reachable',open,kept,byHand,notRecorded,
    note:'Read-only. Agents under notRecorded are in this project folder but not in this run. They may be the user\'s own, so never close them without asking.'};
}
if(require.main===module){
  try{
    const args=process.argv.slice(2);
    if(args.length!==1||args[0].startsWith('-')) throw Error('Usage: node closing.cjs PROJECT_ROOT\nExit: 0 nothing left open, 1 something to close or check, 2 invalid input');
    const root=path.resolve(args[0]);
    const run=JSON.parse(fs.readFileSync(path.join(root,'.orchestration','run.json'),'utf8'));
    const result=check(run,{root,lead:process.env.HC_TERMINAL_ID,terminals:list(),lookup:get});
    console.log(JSON.stringify(result,null,2));
    if(!result.ready) process.exitCode=1;
  }catch(e){console.error(e instanceof SyntaxError?'run.json is not valid JSON.':e.message);process.exitCode=2;}
}
module.exports={check};
