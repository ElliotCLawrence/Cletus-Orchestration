'use strict';
// Run from the confirmed project root. Never follow a supplied destination path.
const fs=require('node:fs');
const path=require('node:path');
const names=['AGENTS.md','CLAUDE.md','GEMINI.md'];

function instructions(args){
  const [root,flag,...selected]=args;
  if(!root || !path.isAbsolute(root) || (flag!==undefined &&
     (flag!=='--create'||!selected.length||new Set(selected).size!==selected.length||
      selected.some(n=>!names.includes(n))))) {
    throw Error('Usage: node instructions.cjs ABSOLUTE_PROJECT_ROOT [--create AGENTS.md CLAUDE.md GEMINI.md]');
  }
  const actual=fs.realpathSync.native('.');
  if(path.resolve(root)!==actual || actual===path.parse(actual).root ||
     !fs.lstatSync(root).isDirectory()) throw Error('Run from the confirmed canonical project directory and pass its exact path');
  const content=fs.readFileSync(path.join(__dirname,'../references/project-template.md'),'utf8');
  const results=[];
  for(const name of flag?selected:names){
    try{
      const collision=fs.readdirSync('.').find(n=>n.toUpperCase()===name.toUpperCase());
      if(collision) results.push({name,status:'preserved',existing:collision});
      else if(!flag) results.push({name,status:'available'});
      else {
        fs.writeFileSync(name,content,{flag:'wx'});
        results.push({name,status:'created'});
      }
    }catch(err){
      results.push({name,status:err.code==='EEXIST'?'preserved':'failed',reason:err.code});
    }
  }
  return {root:actual,results,...(!flag?{preview:content}:{})};
}
try{
  const result=instructions(process.argv.slice(2));
  console.log(JSON.stringify(result,null,2));
  if(result.results.some(r=>r.status==='failed')) process.exitCode=1;
}catch(err){console.error(err.message);process.exitCode=2;}
