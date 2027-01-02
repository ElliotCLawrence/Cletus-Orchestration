'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const runnable = process.platform === 'win32' ? ['.exe','.cmd','.bat','.com'] : [''];
// Efficient starts tools without a shell, so on Windows it can only use these.
const direct = process.platform === 'win32' ? ['.exe'] : [''];
function locate(name, search = process.env.PATH || '', access = fs.accessSync, extensions = runnable) {
  let denied;
  for(const directory of search.split(path.delimiter)) {
    if (!path.isAbsolute(directory)) continue;
    for(const ext of extensions) {
      const p = path.join(directory, name + ext);
      try {
        access(p, fs.constants.X_OK);
        if(fs.statSync(p).isFile()) return {path:p};
      } catch (e) {
        if(e.code==='EACCES'||e.code==='EPERM') denied=e.code;
      }
    }
  }
  return {path:null,code:denied||'ENOENT'};
}

function inspect() {
  const names = ['git','gh','hc','herdr-app','herdr','codex','claude','agy','npm','python','python3','py','rustc','cargo','dotnet'];
  return {os:process.platform, arch:process.arch, node:process.version,
    herdr:require('./runtime.cjs').detect(process.env),
    tools:Object.fromEntries(names.map(name=>[name,locate(name).path])),
    // Found, but only as a wrapper that Efficient cannot start.
    wrappers:['git','codex','claude','agy'].filter(name=>locate(name).path && !locate(name,undefined,undefined,direct).path)};
}

function probe() {
  const report = inspect();
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'agent-readiness-'));
  let step = 'file execution';
  try {
    // No inherited repository, index, author, signing, hooks or global Git config.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|COMSPEC)$/i.test(k)));
    Object.assign(env, {HOME:root,USERPROFILE:root,GIT_CONFIG_NOSYSTEM:'1',
      GIT_CONFIG_GLOBAL:path.join(root,'empty.config'),GIT_TERMINAL_PROMPT:'0'});
    const run = (exe,args)=>execFileSync(exe,args,{cwd:root,env,encoding:'utf8',
      windowsHide:true,timeout:15000,stdio:['ignore','pipe','pipe']}).trim();
    fs.writeFileSync(path.join(root,'check.cjs'),"process.stdout.write('ok')");
    if(run(process.execPath,['check.cjs'])!=='ok') throw Error('unexpected output');
    report.fileExecution = 'PASS';
    if(!report.tools.git) { report.localGit = 'UNTESTED'; return report; }
    const git = (...args)=>run(report.tools.git,['-c','user.name=Local Probe',
      '-c','user.email=probe@example.invalid','-c','commit.gpgSign=false',...args]);
    step = 'git init';
    git('init','--template=','-b','main');
    step = 'git commit';
    git('add','check.cjs');
    git('commit','-m','Probe base');
    step = 'git branch';
    git('checkout','-b','trial');
    fs.appendFileSync(path.join(root,'check.cjs'),'\n// edit\n');
    git('commit','-am','Probe edit');
    const expected = git('rev-parse','HEAD');
    step = 'git merge';
    git('checkout','main');
    git('merge','--ff-only','trial');
    if(git('rev-parse','HEAD')!==expected || git('status','--porcelain')) throw Error('merge mismatch');
    report.localGit = 'PASS';
  } catch(e) {
    report.error = {step,code:e.code || e.status || 'unexpected result'};
    if(!report.fileExecution) report.fileExecution = 'FAIL';
    report.localGit = report.fileExecution === 'PASS' ? 'FAIL' : 'UNTESTED';
  } finally {
    fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
  }
  return report;
}

if(require.main === module) {
  // --inspect only looks. Without it, this also runs a file and Git in a temporary folder, then deletes it.
  const result = process.argv.includes('--inspect') ? inspect() : probe();
  console.log(JSON.stringify(result,null,2));
  if(result.error) process.exitCode = 1;
}
module.exports = {inspect,probe,locate};
