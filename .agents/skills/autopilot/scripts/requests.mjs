// How the progress page asks a run to do something: one small file per request, which the run reads and removes.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = (runDir) => join(runDir, 'requests');

export function addRequest(runDir, request) {
  mkdirSync(folder(runDir), { recursive: true });
  const file = join(folder(runDir), `${Date.now()}-${randomUUID()}.json`);
  writeFileSync(file + '.tmp', JSON.stringify(request));
  renameSync(file + '.tmp', file);
  return file;
}
export function listRequests(runDir) {
  let names = [];
  try { names = readdirSync(folder(runDir)).filter((n) => n.endsWith('.json')).sort(); } catch { /* none yet */ }
  return names.flatMap((n) => {
    const file = join(folder(runDir), n);
    try { const { action, task, answer } = JSON.parse(readFileSync(file, 'utf8')); return [{ file, action, task, answer }]; } catch { return []; }
  });
}
export const removeRequest = (r) => rmSync(r.file, { force: true });
