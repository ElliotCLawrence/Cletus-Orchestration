'use strict';

// Compact, read-only, scoped multi-worker status summary for Herdr Core.
// Never sends input, waits, approves, writes files, reads history, or prints raw records.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');

const MAX_TARGETS = 32;
const ADDRESS_RE = /^t[a-z0-9]+$/;
const IDENTITY_FIELDS = ['name', 'parent', 'pid', 'created_ms'];
const LIMITS = [
  'Read-only status only; no approval, send, wait, kill, rm, or history read.',
  'Receipt checks verify scoped fields (name, parent, pid, created_ms) only; they do not prove caller identity, task completion, or absence of pasted unsent drafts.',
  'In run.json ({workers:[...]}), coreName is the Core terminal name, name is the desktop tab name, closed workers are skipped, and pending reservations without an address are skipped (reported in skippedPending).',
  'attention flags blocked, error, unsent first message, unexpected finished state, receipt mismatch, or unavailable terminal; inspect screen with hc read --lines 0 for attention items, post-send checks, or idle workers without handoffs.',
  'Exit codes: 0 ok (no attention/mismatch/missing/unavailable), 1 attention/mismatch/missing/unavailable, 2 invalid input.'
];

const valid = (ok, msg) => { if (!ok) throw new Error(msg); };
const isRecord = v => v && typeof v === 'object' && !Array.isArray(v);
const isNullableString = v => v === null || typeof v === 'string';

function parseReceipts(data) {
  const fromRun = isRecord(data) && Array.isArray(data.workers);
  const list = Array.isArray(data) ? data : (fromRun ? data.workers : null);
  valid(list !== null, 'Receipts must be a JSON array or {"workers":[...]}');
  const entries = [];
  let skippedClosed = 0;
  let skippedPending = 0;
  let skippedOutside = 0;
  for (const entry of list) {
    valid(isRecord(entry), 'Each receipt must be an object');
    if (fromRun && entry.status === 'closed') {
      skippedClosed++;
      continue;
    }
    if (fromRun && entry.status === 'pending' && (entry.address === undefined || entry.address === null)) {
      skippedPending++;
      continue;
    }
    // Workers that run outside Core have nothing to look up.
    if (fromRun && ['native', 'tui'].includes(entry.transport) && (entry.address === undefined || entry.address === null)) {
      skippedOutside++;
      continue;
    }
    valid(typeof entry.address === 'string' && ADDRESS_RE.test(entry.address), 'Invalid terminal address');
    const receipt = {address: entry.address};
    for (const k of ['ticket', 'role']) {
      if (entry[k] !== undefined) {
        valid(typeof entry[k] === 'string', `Invalid ${k}`);
        receipt[k] = entry[k];
      }
    }
    // In run.json, coreName is the actual Core terminal name; name is the desktop tab name.
    if (Object.hasOwn(entry, 'coreName') && entry.coreName !== undefined) {
      valid(isNullableString(entry.coreName), 'Invalid coreName');
      receipt.name = entry.coreName;
    } else if (!fromRun && Object.hasOwn(entry, 'name') && entry.name !== undefined) {
      valid(isNullableString(entry.name), 'Invalid name');
      receipt.name = entry.name;
    }
    if (Object.hasOwn(entry, 'parent') && entry.parent !== undefined) {
      valid(entry.parent === null || (typeof entry.parent === 'string' && ADDRESS_RE.test(entry.parent)), 'Invalid parent');
      receipt.parent = entry.parent;
    }
    if (entry.pid !== undefined) {
      valid(Number.isInteger(entry.pid) && entry.pid > 0, 'Invalid pid');
      receipt.pid = entry.pid;
    }
    if (Object.hasOwn(entry, 'created_ms') && entry.created_ms !== undefined) {
      valid(Number.isFinite(entry.created_ms) && entry.created_ms >= 0, 'Invalid created_ms');
      receipt.created_ms = entry.created_ms;
    }
    entries.push(receipt);
  }
  entries.skippedClosed = skippedClosed;
  entries.skippedPending = skippedPending;
  entries.skippedOutside = skippedOutside;
  return entries;
}

function parseTargets(value) {
  valid(typeof value === 'string' && value.trim().length > 0, 'Missing targets');
  const ids = value.split(',').map(s => s.trim()).filter(Boolean);
  valid(ids.length > 0, 'Missing targets');
  for (const id of ids) valid(ADDRESS_RE.test(id), `Invalid terminal address: ${id}`);
  const entries = ids.map(address => ({address, unverifiedTarget: true}));
  entries.skippedClosed = 0;
  entries.skippedPending = 0;
  return entries;
}

function normalizeSnapshot(data) {
  if (Array.isArray(data)) {
    const map = {};
    for (const rec of data) {
      if (isRecord(rec) && typeof rec.address === 'string' && ADDRESS_RE.test(rec.address)) map[rec.address] = rec;
    }
    return map;
  }
  valid(isRecord(data), 'Snapshot must be a JSON object or array');
  return data;
}

function lookup(id) {
  const raw = execFileSync('hc', ['get', id, '--json'], {
    encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  return JSON.parse(raw);
}

function observedStatus(rec) {
  if (isRecord(rec.status) && typeof rec.status.state === 'string') return rec.status.state;
  return 'none';
}

function checkReceipt(entry, rec) {
  if (entry.unverifiedTarget) return {receipt: 'unverified', mismatches: []};
  if (rec.address !== entry.address) return {receipt: 'mismatch', mismatches: ['address']};
  const mismatches = [];
  let checked = 0;
  for (const field of IDENTITY_FIELDS) {
    if (!Object.hasOwn(entry, field) || entry[field] === undefined) continue;
    checked++;
    if (rec[field] !== entry[field]) mismatches.push(field);
  }
  if (mismatches.length) return {receipt: 'mismatch', mismatches};
  return {receipt: checked === IDENTITY_FIELDS.length ? 'matched' : 'partial', mismatches: []};
}

function summarize(entries, getRecord, options = {}) {
  const max = options.max ?? 16;
  valid(Number.isInteger(max) && max > 0 && max <= MAX_TARGETS, `max must be 1..${MAX_TARGETS}`);
  valid(entries.length <= max, `Scoped target count (${entries.length}) exceeds max (${max})`);
  const seen = new Set();
  const workers = [];
  const attention = [];
  let failed = false;
  for (const entry of entries) {
    valid(!seen.has(entry.address), `Duplicate target address: ${entry.address}`);
    seen.add(entry.address);
    const base = {address: entry.address};
    if (entry.ticket !== undefined) base.ticket = entry.ticket;
    if (entry.role !== undefined) base.role = entry.role;
    let rec;
    try {
      rec = getRecord(entry.address);
      if (!isRecord(rec)) throw Object.assign(new Error('invalid-response'), {code: 'invalid-response'});
    } catch (e) {
      failed = true;
      const errCode = String(e.code || e.status || 'unavailable');
      workers.push({
        ...base,
        state: 'unavailable',
        status: 'unknown',
        receipt: entry.unverifiedTarget ? 'unverified' : 'missing',
        mismatches: [],
        error: errCode
      });
      attention.push({...base, reasons: ['unavailable'], error: errCode});
      continue;
    }
    const {receipt, mismatches} = checkReceipt(entry, rec);
    const state = typeof rec.state === 'string' ? rec.state : 'unknown';
    const status = observedStatus(rec);
    const row = {
      ...base,
      name: rec.name === null || typeof rec.name === 'string' ? rec.name : null,
      state,
      status,
      receipt,
      mismatches
    };
    const reasons = [];
    if (receipt === 'mismatch') reasons.push('receipt_mismatch');
    if (state === 'finished') reasons.push('finished');
    if (status === 'blocked' || status === 'error') reasons.push(status);
    if (isRecord(rec.first_message) && typeof rec.first_message.sent === 'boolean') {
      row.firstMessageSent = rec.first_message.sent;
      if (rec.first_message.sent === false) {
        reasons.push('first_message_unsent');
        if (typeof rec.first_message.reason === 'string') {
          row.firstMessageReason = rec.first_message.reason;
        }
      }
    }
    if (reasons.length) {
      failed = true;
      const item = {...base, reasons};
      if (row.firstMessageReason !== undefined) item.firstMessageReason = row.firstMessageReason;
      attention.push(item);
    }
    workers.push(row);
  }
  return {
    checkedAt: (options.now ?? new Date()).toISOString(),
    mode: 'read-only',
    skippedClosed: entries.skippedClosed || 0,
    skippedPending: entries.skippedPending || 0,
    skippedOutside: entries.skippedOutside || 0,
    ok: !failed,
    attention,
    workers,
    limits: LIMITS
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === '--help') {
    console.log('node status.cjs (--receipts FILE | --targets t1y,t1z) [--snapshot FILE] [--max 1..32]\nExit: 0 ok, 1 attention/mismatch/missing/unavailable, 2 invalid input');
  } else {
    try {
      const opts = {};
      for (let i = 0; i < args.length; i++) {
        const flag = args[i];
        valid(['--receipts', '--targets', '--snapshot', '--max'].includes(flag), 'Invalid option. See --help.');
        const val = args[++i];
        valid(val && !val.startsWith('--') && !Object.hasOwn(opts, flag), 'Missing or repeated option.');
        opts[flag] = val;
      }
      valid(Boolean(opts['--receipts']) !== Boolean(opts['--targets']), 'Specify exactly one of --receipts or --targets.');
      const entries = opts['--receipts']
        ? parseReceipts(JSON.parse(fs.readFileSync(opts['--receipts'], 'utf8')))
        : parseTargets(opts['--targets']);
      const max = opts['--max'] !== undefined ? Number(opts['--max']) : 16;
      let getRecord = lookup;
      if (opts['--snapshot']) {
        const map = normalizeSnapshot(JSON.parse(fs.readFileSync(opts['--snapshot'], 'utf8')));
        getRecord = id => {
          if (!Object.hasOwn(map, id)) throw Object.assign(new Error('not_found'), {code: 'not_found'});
          return map[id];
        };
      }
      const result = summarize(entries, getRecord, {max});
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
    } catch (e) {
      console.error(e instanceof SyntaxError ? 'Malformed JSON input.' : e.message);
      process.exitCode = 2;
    }
  }
}

module.exports = {summarize, parseReceipts, parseTargets, normalizeSnapshot, checkReceipt, observedStatus, ADDRESS_RE, MAX_TARGETS};
