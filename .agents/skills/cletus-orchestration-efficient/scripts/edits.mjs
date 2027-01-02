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
    if (at !== join(root, rel) && !s.isDirectory()) throw Error('goes through a file as if it were a folder');
  }
  const s = stat(join(root, rel));
  if (s && !s.isFile()) throw Error('is not a file');
  return { file: join(root, rel), exists: Boolean(s) };
}

// Replaces text written with \n, and keeps the line endings the file already has, even if they are mixed.
function lines(old = '') {
  const ends = old.match(/\r?\n/g) ?? [];
  const usual = ends.filter((e) => e === '\r\n').length * 2 > ends.length ? '\r\n' : '\n';
  const count = (t) => t.split('\n').length - 1;
  let text = lf(old);
  return {
    places: (find) => (find ? text.split(lf(find)).length - 1 : 0),
    change(find, replace) {
      const at = text.indexOf(lf(find)), first = count(text.slice(0, at)), gone = count(lf(find));
      const were = ends.slice(first, first + gone);
      ends.splice(first, gone, ...Array.from({ length: count(lf(replace)) }, (_, i) => were[i] ?? usual));
      text = text.slice(0, at) + lf(replace) + text.slice(at + lf(find).length);
    },
    result: () => { let i = 0; return text.replace(/\n/g, () => ends[i++]); },
    all: (content) => lf(content).replaceAll('\n', usual),
  };
}
const lf = (t) => t.replaceAll('\r\n', '\n');

// Checks everything before it writes anything, and puts everything back if a write fails. Returns the problems, or an empty list once all edits are made.
export function applyEdits(folder, files) {
  const root = realpathSync.native(folder);
  const problems = [], work = [], seen = new Set();
  for (const f of files) {
    try {
      const { file, exists } = target(root, f.path);
      const key = file.toLowerCase();
      if (seen.has(key)) throw Error('is listed twice');
      if ([...seen].some((k) => k.startsWith(key + sep) || key.startsWith(k + sep))) throw Error('is used both as a file and as a folder');
      seen.add(key);
      if (f.action === 'delete') {
        if (!exists) throw Error('does not exist');
        work.push({ path: f.path, file, exists });
        continue;
      }
      const raw = exists ? readFileSync(file) : null;
      const old = raw?.toString('utf8');
      if (raw && (raw.includes(0) || !Buffer.from(old).equals(raw))) throw Error('is not a text file');
      const now = lines(old);
      let text;
      if (f.action === 'write') {
        if (typeof f.content !== 'string') throw Error('needs "content"');
        text = now.all(f.content);
      } else {
        if (!exists) throw Error('does not exist, so use "write"');
        if (!f.changes?.length) throw Error('needs "changes"');
        for (const c of f.changes) {
          const n = now.places(c.find);
          if (n !== 1) throw Error(`has ${n} places that match this "find", which needs exactly one: ${c.find.slice(0, 120)}`);
          now.change(c.find, c.replace);
        }
        text = now.result();
      }
      work.push({ path: f.path, file, exists, text });
    } catch (e) { problems.push(`${f.path} ${e.message}`); }
  }
  if (problems.length) return problems;
  const undo = [];
  for (const { path, file, exists, text } of work) {
    try {
      if (exists) {
        const was = readFileSync(file), { mode } = stat(file);
        undo.push(() => { if (!stat(file) || !readFileSync(file).equals(was)) writeFileSync(file, was, { mode }); });
      } else {
        const made = mkdirSync(dirname(file), { recursive: true }); // the first folder it had to make
        undo.push(() => rmSync(made ?? file, { recursive: true, force: true }));
      }
      if (text === undefined) rmSync(file);
      else writeFileSync(file, text);
    } catch (e) {
      for (const back of undo.reverse()) back();
      return [`${path} could not be ${text === undefined ? 'deleted' : 'written'} (${e.code ?? e.message})`];
    }
  }
  return [];
}
