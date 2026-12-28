'use strict';
const {execFileSync} = require('node:child_process');

function detect(env, get) {
  const id = env.HC_TERMINAL_ID;
  const tui = env.HERDR_ENV === '1';
  if (id && tui) return {runtime:'ambiguous', check:'choose-runtime'};
  if (!id) return tui ? {runtime:'tui',check:'verify-caller-pane'} :
    {runtime:'none',check:'no-control'};
  const runtime = 'core';
  if (!/^t[a-z0-9]+$/.test(id)) return {runtime,check:'unrecognized-address'};
  if (!get) return {runtime,check:'unverified'};
  try {
    const record = get(id);
    if (record.address !== id) return {runtime,check:'address-mismatch'};
    if (record.state !== 'live') return {runtime,check:'not-live'};
    return {runtime,check:'verify-caller-identity',address:id,pid:record.pid};
  } catch (e) {
    return {runtime,check:'unavailable',code:e.code || e.status || 'invalid-response'};
  }
}

function lookup(id) {
  const raw = execFileSync('hc',['get',id,'--json'],{
    encoding:'utf8',timeout:8000,windowsHide:true,stdio:['ignore','pipe','pipe']
  });
  return JSON.parse(raw);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--verify-core')) {
    console.error('Usage: node runtime.cjs [--verify-core]');
    process.exitCode = 2;
  } else {
    console.log(JSON.stringify(detect(process.env, args.length ? lookup : undefined)));
  }
}
module.exports = {detect,lookup};
