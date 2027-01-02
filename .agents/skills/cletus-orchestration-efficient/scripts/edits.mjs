// Antigravity's own sandbox and folder rules let it write anywhere, but its rules against all writing hold.
// So it only reads, returns its edits, and this script writes them, never outside the given folder.
import { lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const EDITS = {
  type: 'object', additionalProperties: false, required: ['reply', 'files'],
  properties: {
    reply: { type: 'string' },
    files: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['path', 'action'], properties: {
      path: { type: 'string' }, action: { type: 'string', enum: ['write', 'change', 'delete'] }, content: { type: 'string' },
      changes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['find', 'replace'], properties: { find: { type: 'string' }, replace: { type: 'string' } } } },
    } } },
  },
};
export const HOW = `You can only read files here. Do not try to write any. Return your edits instead, and a script makes them:
- "reply": your answer to the task.
- "files": one entry for each file to edit, with its path relative to the project. Action "change" edits an existing file: each "find" must be copied exactly and occur exactly once in the file, and "replace" takes its place. Action "write" creates a file, or replaces a small one, with the full "content". Action "delete" removes a file, only if the task asks for it.
Leave "files" empty if nothing should change. Never shorten code with comments such as "rest unchanged".`;

const stat = (p) => lstatSync(p, { throwIfNoEntry: false });
// Windows treats some names as other files: streams (a:b), trailing dots, short names and devices.
const ODD = /[:*?"<>|\0-\x1f]|[. ]$|^\.git$|^git~\d+$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

function target(root, path) {
  const rel = relative(root, resolve(root, path));
  const parts = rel.split(sep);
  if (!rel || isAbsolute(rel) || parts[0] === '..') throw Error('is outside the project');
  if (parts.some((p) => ODD.test(p)) || path.split(/[\\/]/).some((p) => /^\.git[. ]*$/i.test(p))) throw Error('has a name that is not allowed');
  // No part may be a link, because it could lead anywhere.
  let at = root;
  for (const p of parts) {
    at = join(at, p);
    const s = stat(at);
    if (!s) break;
    if (s.isSymbolicLink()) throw Error('goes through a link');
  }
  const s = stat(join(root, rel));
  if (s && !s.isFile()) throw Error('is not a file');
  return { file: join(root, rel), exists: Boolean(s) };
}

// Checks everything before it writes anything. Returns the problems, or an empty list once all edits are made.
export function applyEdits(folder, files) {
  const root = realpathSync.native(folder);
  const problems = [], work = [], seen = new Set();
  for (const f of files) {
    try {
      const { file, exists } = target(root, f.path);
      const key = file.toLowerCase();
      if (seen.has(key)) throw Error('is listed twice');
      seen.add(key);
      if (f.action === 'delete') {
        if (!exists) throw Error('does not exist');
        work.push({ file });
        continue;
      }
      const raw = exists ? readFileSync(file) : null;
      const old = raw?.toString('utf8');
      if (raw && (raw.includes(0) || !Buffer.from(old).equals(raw))) throw Error('is not a text file');
      const crlf = old?.includes('\r\n');
      const lf = (t) => t.replaceAll('\r\n', '\n');
      let text;
      if (f.action === 'write') {
        if (typeof f.content !== 'string') throw Error('needs "content"');
        text = lf(f.content);
      } else {
        if (!exists) throw Error('does not exist, so use "write"');
        if (!f.changes?.length) throw Error('needs "changes"');
        text = lf(old);
        for (const c of f.changes) {
          const n = c.find ? text.split(lf(c.find)).length - 1 : 0;
          if (n !== 1) throw Error(`has ${n} places that match this "find", which needs exactly one: ${c.find.slice(0, 120)}`);
          text = text.replace(lf(c.find), () => lf(c.replace));
        }
      }
      work.push({ file, text: crlf ? text.replaceAll('\n', '\r\n') : text });
    } catch (e) { problems.push(`${f.path} ${e.message}`); }
  }
  if (problems.length) return problems;
  for (const { file, text } of work) {
    if (text === undefined) rmSync(file);
    else { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
  }
  return [];
}
