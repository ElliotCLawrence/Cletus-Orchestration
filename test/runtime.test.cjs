'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {detect} = require('../.agents/skills/agent-readiness/scripts/runtime.cjs');
const env = {HC_TERMINAL_ID:'t7'};

test('neither, TUI, dual and malformed markers never call Core',()=>{
  let count = 0;
  const get = ()=>{ count++; };
  assert.equal(detect({},get).runtime,'none');
  assert.equal(detect({HERDR_ENV:'0'},get).runtime,'none');
  assert.equal(detect({HERDR_ENV:'1'},get).runtime,'tui');
  assert.equal(detect({...env,HERDR_ENV:'1'},get).check,'choose-runtime');
  for (const id of ['--help','--t1z','remote/t7','remote/t1z','T1z','t1 test']) {
    assert.equal(detect({HC_TERMINAL_ID:id},get).check,'unrecognized-address');
  }
  assert.equal(count,0);
});

test('Core accepts local alphanumeric addresses while keeping TUI separate',()=>{
  const result = detect({HC_TERMINAL_ID:'t1z'},id=>({address:id,state:'live',pid:33}));
  assert.deepEqual(result,{runtime:'core',check:'verify-caller-identity',address:'t1z',pid:33});
  assert.equal(detect({HC_TERMINAL_ID:'t1z',HERDR_ENV:'1'},()=>{throw Error('must not call');}).check,'choose-runtime');
  assert.equal(detect({HERDR_ENV:'1'},()=>{throw Error('must not call');}).runtime,'tui');
});

test('Core marker alone cannot validate a live caller',()=>{
  assert.equal(detect(env).check,'unverified');
  const result = detect(env,id=>({address:id,state:'live',pid:22,argv:['private']}));
  assert.deepEqual(result,{runtime:'core',check:'verify-caller-identity',address:'t7',pid:22});
});

test('finished, inaccessible and mismatched Core callers stop safely',()=>{
  assert.equal(detect(env,()=>({address:'t7',state:'finished'})).check,'not-live');
  assert.equal(detect(env,()=>({address:'t8',state:'live'})).check,'address-mismatch');
  for(const code of ['EACCES','ENOENT','ETIMEDOUT']) {
    const result=detect(env,()=>{throw Object.assign(Error('private'),{code});});
    assert.deepEqual(result,{runtime:'core',check:'unavailable',code});
  }
});
