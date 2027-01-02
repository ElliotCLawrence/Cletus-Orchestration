// Antigravity's own sandbox and folder rules let it write anywhere, but its rules against all writing hold.
// So it only reads, returns its edits, and this script writes them, never outside the given folder.
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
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
// The same file can have several names, for example on a Mac, so files are also compared by their number on the disk.
const idOf = (p) => { const s = lstatSync(p, { throwIfNoEntry: false, bigint: true }); return s?.ino ? `${s.dev}:${s.ino}` : undefined; };
const missing = (folder) => (stat(folder) ? [] : [...missing(dirname(folder)), folder]);
// Windows treats some names as other files: streams (a:b), trailing dots, short names and devices.
// A Mac ignores invisible characters, so ".git" could hide behind one.
const ODD = /[:*?"<>|\0-\x1f]|\p{Default_Ignorable_Code_Point}|[. ]$|^\.git$|^git~\d+$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/iu;

function target(root, path) {
  const rel = relative(root, resolve(root, path));
  const parts = rel.split(sep);
  if (!rel || isAbsolute(rel) || parts[0] === '..') throw Error('is outside the project');
  if (parts.some((p) => ODD.test(p)) || path.split(/[\\/]/).some((p) => /^\.git[. ]*$/i.test(p))) throw Error('has a name that is not allowed');
  // No part may be a link, because it could lead anywhere.
  let at = root;
  const git = idOf(join(root, '.git'));
  for (const p of parts) {
    at = join(at, p);
    const s = stat(at);
    if (!s) break;
    if (git && idOf(at) === git) throw Error('has a name that is not allowed');
    if (s.isSymbolicLink()) throw Error('goes through a link');
    if (at !== join(root, rel) && !s.isDirectory()) throw Error('goes through a file as if it were a folder');
  }
  const s = stat(join(root, rel));
  if (s && !s.isFile()) throw Error('is not a file');
  // An existing file keeps its own spelling, such as README.md when asked for readme.md on Windows or a Mac.
  return { file: s ? realpathSync.native(join(root, rel)) : join(root, rel), exists: Boolean(s) };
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
  const problems = [], work = [], seen = new Set(), ids = new Set();
  for (const f of files) {
    try {
      const { file, exists } = target(root, f.path);
      const key = file.normalize('NFC').toLowerCase(), id = idOf(file);
      if (seen.has(key) || (id && ids.has(id))) throw Error('is listed twice');
      if ([...seen].some((k) => k.startsWith(key + sep) || key.startsWith(k + sep))) throw Error('is used both as a file and as a folder');
      seen.add(key);
      if (id) ids.add(id);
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
  // New contents are written in full first. Then files are only moved, so a full disk cannot lose one. Nothing is
  // written in place, because a file may share its contents with one outside the project (a hard link).
  let stage, at;
  const undo = [], kept = (i) => join(stage, `${i}.old`), made = (i) => join(stage, `${i}.new`);
  try {
    stage = mkdtempSync(join(root, '.cletus-edits-'));
    writeFileSync(join(stage, '.gitignore'), '*\n'); // if it is ever left behind, Git must not take a private original from it
    for (const [i, { file, exists, text }] of work.entries()) {
      at = work[i];
      if (text === undefined) continue;
      const mode = exists ? stat(file).mode & 0o777 : undefined;
      writeFileSync(made(i), text, { mode });
      if (exists) chmodSync(made(i), mode);
    }
    for (const [i, { file, exists, text }] of work.entries()) {
      at = work[i];
      if (exists) {
        renameSync(file, kept(i));
        undo.push(() => { if (stat(file)) throw Error('in use'); renameSync(kept(i), file); }); // never over something newer
      } else {
        for (const folder of missing(dirname(file))) { mkdirSync(folder); undo.push(() => rmdirSync(folder)); }
      }
      if (text === undefined) continue;
      if (stat(file)) throw Error('something else was created there');
      const id = idOf(made(i));
      renameSync(made(i), file);
      undo.push(() => { if (idOf(file) === id) rmSync(file); });
    }
  } catch (e) {
    const left = undo.reverse().filter((back) => { try { back(); } catch { return true; } });
    const what = `${at?.path ?? 'The project'} could not be ${at && at.text === undefined ? 'deleted' : 'written'} (${e.code ?? e.message})`;
    if (left.length) throw Error(`${what}, and some edits could not be undone. The original files are in ${stage}`);
    if (stage) rmSync(stage, { recursive: true, force: true });
    return [what];
  }
  rmSync(stage, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  return [];
}
