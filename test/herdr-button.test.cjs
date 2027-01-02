'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const script = path.join(__dirname,'../app/herdr-button/install.cjs');
const {install} = require(script);

const LAYOUT = {type:'row',children:[{id:'sidebar',type:'column',children:[{id:'agents',type:'block'},{id:'sidebar-footer',type:'block'}]},{id:'work',type:'column',children:[]}]};
function herdr(t,{shown,layouts={}}={}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'herdr home '));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  fs.mkdirSync(path.join(home,'layouts'));
  const write=(name,value)=>fs.writeFileSync(path.join(home,name),JSON.stringify(value));
  write('installed.json',{'layout:main':{},'layout:win98':{}});
  if(shown) write('shared.json',{layout:shown});
  for(const [name,value] of Object.entries({main:LAYOUT,win98:{type:'row',children:[]},...layouts})) write(`layouts/${name}.json`,value);
  const sidebar=name=>JSON.parse(fs.readFileSync(path.join(home,'layouts',`${name}.json`),'utf8')).children[0].children.map(c=>c.id);
  return {home,sidebar,text:name=>fs.readFileSync(path.join(home,'layouts',name),'utf8'),list:()=>fs.readdirSync(path.join(home,'layouts')).sort()};
}

test('the layout in use gets the button once, with a backup',t=>{
  const h=herdr(t,{shown:'mine',layouts:{mine:LAYOUT}});
  const was=h.text('mine.json');
  const r=install(h.home);
  assert.deepEqual([r.layout,r.added,r.switchTo],['mine',true,false]);
  assert.deepEqual(h.sidebar('mine'),['agents','cletus','sidebar-footer']);
  assert.equal(h.text('mine.json.before-cletus'),was);
  assert.deepEqual(fs.readdirSync(path.join(h.home,'mods/cletus')).sort(),['main.js','mod.json','pug.svg']);
  assert(!fs.existsSync(path.join(h.home,'.installing-cletus')));
  const now=h.text('mine.json');
  fs.writeFileSync(path.join(h.home,'mods/cletus/main.js'),'// Cletus Orchestration, older');
  assert.equal(install(h.home).added,false);
  assert.equal(h.text('mine.json'),now);
  assert.equal(h.text('mine.json.before-cletus'),was);
  assert.equal(fs.readFileSync(path.join(h.home,'mods/cletus/main.js'),'utf8'),fs.readFileSync(path.join(path.dirname(script),'main.js'),'utf8'));
});

test("Herdr's own layout is copied, never changed",t=>{
  for(const shown of [undefined,'main']){
    const h=herdr(t,{shown}), was=h.text('main.json');
    const r=install(h.home);
    assert.deepEqual([r.layout,r.switchTo],['cletus',true]);
    assert.equal(h.text('main.json'),was);
    assert.deepEqual(h.sidebar('cletus'),['agents','cletus','sidebar-footer']);
    assert.equal(install(h.home).added,false);
  }
});

test("each of Herdr's layouts gets its own copy",t=>{
  const h=herdr(t,{layouts:{terminals:LAYOUT}});
  fs.writeFileSync(path.join(h.home,'installed.json'),JSON.stringify({'layout:main':{},'layout:terminals':{}}));
  assert.equal(install(h.home).layout,'cletus');
  const r=install(h.home,'terminals');
  assert.deepEqual([r.layout,r.added],['cletus-terminals',true]);
  assert.deepEqual(h.sidebar('cletus-terminals'),['agents','cletus','sidebar-footer']);
});

test('a layout that may belong to Herdr is never changed in place',t=>{
  const h=herdr(t,{layouts:{terminals:LAYOUT}}), was=[h.text('main.json'),h.text('terminals.json')];
  assert.throws(()=>install(h.home,'MAIN'),/no layout called/);
  fs.rmSync(path.join(h.home,'installed.json'));
  assert.equal(install(h.home,'terminals').layout,'cletus-terminals');
  assert.deepEqual([h.text('main.json'),h.text('terminals.json')],was);
  fs.writeFileSync(path.join(h.home,'shared.json'),JSON.stringify({layout:'cletus-terminals'}));
  assert.deepEqual([install(h.home).layout,install(h.home).added],['cletus-terminals',false]);
});

test('a problem leaves everything as it was',t=>{
  const same=(h,act,message)=>{const before=h.list();assert.throws(act,message);assert.deepEqual(h.list(),before);assert(!fs.existsSync(path.join(h.home,'mods/cletus/mod.json')));};
  const old=herdr(t,{shown:'win98'});
  same(old,()=>install(old.home),/no "sidebar-footer"/);
  same(old,()=>install(old.home,'missing'),/no layout called/);
  same(old,()=>install(old.home,'../main'),/no layout called/);
  const taken=herdr(t);
  fs.mkdirSync(path.join(taken.home,'mods/cletus'),{recursive:true});
  fs.writeFileSync(path.join(taken.home,'mods/cletus/main.js'),'someone else');
  same(taken,()=>install(taken.home),/Another mod/);
  const r=spawnSync(process.execPath,[script,'--home',path.join(old.home,'none')],{encoding:'utf8'});
  assert.equal(r.status,1);
  assert.match(r.stderr,/herdr\.dev.*Nothing was changed/s);
  assert.equal(spawnSync(process.execPath,[script,'--what']).status,2);
});
