'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const statusPath = require.resolve('../.agents/skills/cletus-orchestration-heavy/scripts/status.cjs');
const {summarize, parseReceipts, parseTargets} = require(statusPath);

const now = new Date('2026-12-27T05:00:00Z');

test('status checks real Core shapes, null name/parent, nested status.state and omits raw fields', () => {
  const receipts = parseReceipts([
    {address:'t1y',ticket:'U3',role:'builder',name:'u3-build',parent:null,pid:1234,created_ms:1798344000000},
    {address:'t1z',ticket:'R3',role:'reviewer',name:null,parent:'t1y',pid:5678,created_ms:1798344060000},
    {address:'t2a',ticket:'T3',role:'tester',name:'t3-test',parent:'t1y',pid:2222,created_ms:1798344120000},
    {address:'t2b',ticket:'B2',role:'builder',name:'b2-build',parent:'t1y',pid:9999,created_ms:1798344180000}
  ]);
  const records = {
    t1y:{address:'t1y',name:'u3-build',parent:null,pid:1234,created_ms:1798344000000,state:'live',
      status:{state:'working'},socket:'SECRET',env:{TOKEN:'NOPE'},history:'RAW DUMP',first_message:{sent:true}},
    t1z:{address:'t1z',name:null,parent:'t1y',pid:5678,created_ms:1798344060000,state:'live',
      status:{state:'done'},first_message:{sent:false,reason:'blocked'}},
    t2a:{address:'t2a',name:'t3-test',parent:'t1y',pid:3333,created_ms:1798344999999,state:'finished',
      status:{state:'idle'}}
  };
  const out = summarize(receipts, id => {
    if (!Object.hasOwn(records, id)) throw Object.assign(new Error('not_found'), {code:'not_found'});
    return records[id];
  }, {now});
  assert.equal(out.mode, 'read-only');
  assert.equal(out.ok, false);
  assert.equal(out.workers[0].receipt, 'matched');
  assert.equal(out.workers[0].status, 'working');
  assert.equal(out.workers[0].firstMessageSent, true);
  assert.equal(out.workers[1].receipt, 'matched');
  assert.equal(out.workers[1].name, null);
  assert.equal(out.workers[1].status, 'done');
  assert.equal(out.workers[1].firstMessageSent, false);
  assert.equal(out.workers[1].firstMessageReason, 'blocked');
  assert.equal(out.workers[2].receipt, 'mismatch');
  assert.deepEqual(out.workers[2].mismatches, ['pid','created_ms']);
  assert.equal(out.workers[3].receipt, 'missing');
  assert.equal(out.workers[3].error, 'not_found');
  const text = JSON.stringify(out);
  assert(!text.includes('SECRET') && !text.includes('TOKEN') && !text.includes('RAW DUMP'));
  assert(out.limits.length >= 3);
});

test('run.json uses coreName for Core name, ignores tab name and skips closed workers', () => {
  const receipts = parseReceipts({
    workers: [
      {address:'t1y',ticket:'B1',role:'builder',status:'closed',name:'B1 builder agy r1',coreName:'old-closed'},
      {address:'t1z',ticket:'U3',role:'builder',status:'working',name:'U3 builder agy r2',coreName:'u3-build',
        parent:null,pid:42,created_ms:1798344000000}
    ]
  });
  assert.equal(receipts.skippedClosed, 1);
  assert.equal(receipts.length, 1);
  const out = summarize(receipts, () => ({
    address:'t1z',name:'u3-build',parent:null,pid:42,created_ms:1798344000000,state:'live',status:{state:'working'}
  }), {now});
  assert.equal(out.ok, true);
  assert.equal(out.skippedClosed, 1);
  assert.equal(out.workers[0].receipt, 'matched');
  assert.equal(out.workers[0].name, 'u3-build');
});

test('status counts workers outside Core instead of failing on them', () => {
  const entries = parseReceipts({workers: [{role: 'tester', status: 'working', transport: 'native'}, {address: 't2', status: 'working'}]});
  assert.equal(entries.length, 1);
  assert.equal(entries.skippedOutside, 1);
  assert.throws(() => parseReceipts({workers: [{role: 'tester', status: 'working'}]}), /Invalid terminal address/);
});

test('status accepts alphanumeric local addresses and rejects remote, flags and uppercase', () => {
  const out = summarize(parseTargets('t1y,t1z'), id => ({address:id,name:null,state:'live',status:{state:'idle'}}), {now});
  assert.deepEqual(out.workers.map(w => w.receipt), ['unverified','unverified']);
  assert.equal(out.ok, true);
  for (const bad of ['machine/t1y','--t1y','T1y','t1y;rm','review-name','']) {
    assert.throws(() => parseTargets(bad), /Invalid|Missing/);
  }
  assert.throws(() => summarize(parseTargets('t1y,t1z'), () => ({}), {max:1}), /exceeds max/);
  assert.throws(() => summarize(parseTargets('t1y,t1y'), () => ({address:'t1y'})), /Duplicate/);
});

test('status CLI fails closed with documented exit codes 0, 1 and 2', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const receiptsFile = path.join(dir, 'run.json');
  const okSnap = path.join(dir, 'ok.json');
  const badSnap = path.join(dir, 'bad.json');
  fs.writeFileSync(receiptsFile, JSON.stringify({
    workers: [
      {address:'t1y',status:'closed',name:'Old tab',coreName:'old'},
      {address:'t1z',ticket:'U3',role:'builder',status:'working',name:'U3 builder agy r2',coreName:'u3-build',
        parent:null,pid:42,created_ms:1798344000000}
    ]
  }));
  fs.writeFileSync(okSnap, JSON.stringify([
    {address:'t1z',name:'u3-build',parent:null,pid:42,created_ms:1798344000000,state:'live',status:{state:'working'}}
  ]));
  fs.writeFileSync(badSnap, JSON.stringify([
    {address:'t1z',name:'wrong-name',parent:null,pid:42,created_ms:1798344000000,state:'live',status:{state:'working'}}
  ]));
  const ok = spawnSync(process.execPath, [statusPath, '--receipts', receiptsFile, '--snapshot', okSnap], {encoding:'utf8'});
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).workers[0].receipt, 'matched');
  const mismatch = spawnSync(process.execPath, [statusPath, '--receipts', receiptsFile, '--snapshot', badSnap], {encoding:'utf8'});
  assert.equal(mismatch.status, 1);
  assert.equal(JSON.parse(mismatch.stdout).workers[0].receipt, 'mismatch');
  const invalid = spawnSync(process.execPath, [statusPath, '--receipts', receiptsFile, '--targets', 't1z'], {encoding:'utf8'});
  assert.equal(invalid.status, 2);
});

test('status flags blocked, error, unsent first message and finished open workers in attention with exit 1', t => {
  const receipts = parseReceipts([
    {address:'t1a',ticket:'B1',role:'builder',name:'b1',parent:null,pid:11,created_ms:100},
    {address:'t1b',ticket:'B2',role:'builder',name:'b2',parent:null,pid:22,created_ms:200},
    {address:'t1c',ticket:'B3',role:'builder',name:'b3',parent:null,pid:33,created_ms:300},
    {address:'t1d',ticket:'B4',role:'builder',name:'b4',parent:null,pid:44,created_ms:400}
  ]);
  const records = {
    t1a:{address:'t1a',name:'b1',parent:null,pid:11,created_ms:100,state:'live',status:{state:'blocked'},first_message:{sent:true}},
    t1b:{address:'t1b',name:'b2',parent:null,pid:22,created_ms:200,state:'live',status:{state:'error'},first_message:{sent:true}},
    t1c:{address:'t1c',name:'b3',parent:null,pid:33,created_ms:300,state:'live',status:{state:'idle'},first_message:{sent:false,reason:'prompt'}},
    t1d:{address:'t1d',name:'b4',parent:null,pid:44,created_ms:400,state:'finished',status:{state:'done'},first_message:{sent:true}}
  };
  const out = summarize(receipts, id => records[id], {now});
  assert.equal(out.ok, false);
  assert.deepEqual(out.attention, [
    {address:'t1a',ticket:'B1',role:'builder',reasons:['blocked']},
    {address:'t1b',ticket:'B2',role:'builder',reasons:['error']},
    {address:'t1c',ticket:'B3',role:'builder',reasons:['first_message_unsent'],firstMessageReason:'prompt'},
    {address:'t1d',ticket:'B4',role:'builder',reasons:['finished']}
  ]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-attn-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const rf = path.join(dir, 'receipts.json');
  const sf = path.join(dir, 'snap.json');
  fs.writeFileSync(rf, JSON.stringify([{address:'t1a',name:'b1',parent:null,pid:11,created_ms:100}]));
  fs.writeFileSync(sf, JSON.stringify([records.t1a]));
  const res = spawnSync(process.execPath, [statusPath, '--receipts', rf, '--snapshot', sf], {encoding:'utf8'});
  assert.equal(res.status, 1);
  assert.deepEqual(JSON.parse(res.stdout).attention[0].reasons, ['blocked']);
});

test('status skips pending ledger reservations without an address, reports skippedPending, and rejects other missing addresses', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-pending-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const snap = path.join(dir, 'snap.json');
  fs.writeFileSync(snap, JSON.stringify([
    {address:'t1a',name:'b1',parent:null,pid:11,created_ms:100,state:'live',status:{state:'blocked'},first_message:{sent:true}},
    {address:'t1b',name:'b2',parent:null,pid:22,created_ms:200,state:'live',status:{state:'working'},first_message:{sent:true}}
  ]));
  // Pending reservation without address + blocked worker => exit 1, skippedPending: 1, blocked worker in attention.
  const pendingBlocked = path.join(dir, 'pending-blocked.json');
  fs.writeFileSync(pendingBlocked, JSON.stringify({
    workers: [
      {ticket:'R1',role:'reviewer',status:'pending'},
      {address:'t1a',ticket:'B1',role:'builder',status:'working',coreName:'b1',parent:null,pid:11,created_ms:100}
    ]
  }));
  const r1 = spawnSync(process.execPath, [statusPath, '--receipts', pendingBlocked, '--snapshot', snap], {encoding:'utf8'});
  assert.equal(r1.status, 1);
  const out1 = JSON.parse(r1.stdout);
  assert.equal(out1.ok, false);
  assert.equal(out1.skippedPending, 1);
  assert.deepEqual(out1.attention, [{address:'t1a',ticket:'B1',role:'builder',reasons:['blocked']}]);
  // Pending reservation with null address + healthy worker => exit 0, skippedPending: 1.
  const pendingOk = path.join(dir, 'pending-ok.json');
  fs.writeFileSync(pendingOk, JSON.stringify({
    workers: [
      {ticket:'R1',role:'reviewer',status:'pending',address:null},
      {address:'t1b',ticket:'B2',role:'builder',status:'working',coreName:'b2',parent:null,pid:22,created_ms:200}
    ]
  }));
  const r2 = spawnSync(process.execPath, [statusPath, '--receipts', pendingOk, '--snapshot', snap], {encoding:'utf8'});
  assert.equal(r2.status, 0);
  const out2 = JSON.parse(r2.stdout);
  assert.equal(out2.ok, true);
  assert.equal(out2.skippedPending, 1);
  assert.deepEqual(out2.attention, []);
  // Non-pending entry without address, pending with invalid address, or non-ledger array still exit 2.
  for (const [name, payload] of [
    ['working-no-addr.json', {workers:[{ticket:'B1',role:'builder',status:'working'}]}],
    ['pending-bad-addr.json', {workers:[{ticket:'R1',role:'reviewer',status:'pending',address:'bad'}]}],
    ['pending-case.json', {workers:[{ticket:'R1',role:'reviewer',status:'Pending'}]}],
    ['raw-array-pending.json', [{ticket:'R1',role:'reviewer',status:'pending'}]]
  ]) {
    const f = path.join(dir, name);
    fs.writeFileSync(f, JSON.stringify(payload));
    const bad = spawnSync(process.execPath, [statusPath, '--receipts', f, '--snapshot', snap], {encoding:'utf8'});
    assert.equal(bad.status, 2, name);
  }
});
